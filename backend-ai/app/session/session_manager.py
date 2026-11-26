import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional

from app.config import EXERCISE_MET, SPEED_PRESETS
from app.models.schemas import ExerciseName, SessionFinalizeResponse, SessionInitRequest, WorkoutMode, WorkoutSpeed
from app.voice.number_parser import extract_spoken_number, validate_rep_count


@dataclass
class WorkoutSessionState:
    session_id: str
    user_id: int
    exercise_name: ExerciseName
    workout_mode: WorkoutMode
    workout_speed: Optional[WorkoutSpeed]
    target_value: Optional[int]
    user_weight_kg: float
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    start_monotonic: float = field(default_factory=time.monotonic)
    completed_reps: int = 0
    hold_seconds: float = 0.0
    stage: str = "ready"
    status: str = "active"
    is_paused: bool = False
    total_checked_frames: int = 0
    valid_posture_frames: int = 0
    posture_warnings_count: int = 0
    feedback_summary: Dict[str, int] = field(default_factory=dict)
    recognized_voice_counts: List[int] = field(default_factory=list)
    rep_timestamps: List[float] = field(default_factory=list)
    last_feedback_text: str = "Position yourself in front of the camera."
    last_posture_ok: bool = True
    last_voice_transcript: str = ""
    last_voice_status: str = "Say your rep count aloud."
    last_voice_accepted_at: float = 0.0

    def elapsed_seconds(self) -> int:
        return max(0, int(round(time.monotonic() - self.start_monotonic)))

    def posture_score(self) -> float:
        if self.total_checked_frames == 0:
            return 100.0
        return round((self.valid_posture_frames / self.total_checked_frames) * 100.0, 2)

    def estimate_calories(self, duration_sec: Optional[int] = None) -> float:
        secs = self.elapsed_seconds() if duration_sec is None else max(0, duration_sec)
        met = EXERCISE_MET.get(self.exercise_name, 4.5)
        speed_key = self.workout_speed or "medium"
        met_factor = SPEED_PRESETS.get(speed_key, SPEED_PRESETS["medium"])["met_factor"]
        calories = met * met_factor * self.user_weight_kg * (secs / 3600.0)
        return round(calories, 2)

    def apply_pose_analysis(self, result) -> None:
        self.total_checked_frames += 1
        if result.posture_ok:
            self.valid_posture_frames += 1
        else:
            self.posture_warnings_count += 1
            self.feedback_summary[result.feedback] = (
                self.feedback_summary.get(result.feedback, 0) + 1
            )

        self.stage = result.stage
        self.last_posture_ok = result.posture_ok
        self.last_feedback_text = result.feedback

        if self.workout_mode == "trainer":
            if result.rep_increment > 0:
                self.completed_reps += result.rep_increment
                self.rep_timestamps.append(time.monotonic())
            if result.hold_delta_sec > 0:
                self.hold_seconds += result.hold_delta_sec

    def apply_voice_transcript(self, transcript: str) -> Dict[str, object]:
        self.last_voice_transcript = transcript.strip()
        if self.workout_mode != "user" or self.is_paused:
            return {
                "accepted": False,
                "transcript": self.last_voice_transcript,
                "completed_reps": self.completed_reps,
                "voice_status": self.last_voice_status,
            }

        candidate = extract_spoken_number(transcript)
        accepted, reason = validate_rep_count(
            candidate,
            self.completed_reps,
            self.last_voice_accepted_at,
        )
        self.last_voice_status = reason

        if accepted and candidate is not None:
            self.completed_reps = candidate
            self.recognized_voice_counts.append(candidate)
            self.rep_timestamps.append(time.monotonic())
            self.last_voice_accepted_at = time.monotonic()

        return {
            "accepted": accepted,
            "recognized_number": candidate,
            "transcript": self.last_voice_transcript,
            "completed_reps": self.completed_reps,
            "voice_status": reason,
        }


class SessionManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._sessions: Dict[str, WorkoutSessionState] = {}

    def create_session(self, req: SessionInitRequest) -> WorkoutSessionState:
        with self._lock:
            state = WorkoutSessionState(
                session_id=req.session_id,
                user_id=req.user_id,
                exercise_name=req.exercise_name,
                workout_mode=req.workout_mode,
                workout_speed=req.workout_speed if req.workout_mode == "trainer" else None,
                target_value=req.target_value,
                user_weight_kg=req.user_weight_kg,
            )
            self._sessions[req.session_id] = state
            return state

    def get_session(self, session_id: str) -> Optional[WorkoutSessionState]:
        with self._lock:
            return self._sessions.get(session_id)

    def active_count(self) -> int:
        with self._lock:
            return len(self._sessions)

    def finalize_session(self, session_id: str) -> Optional[SessionFinalizeResponse]:
        with self._lock:
            state = self._sessions.pop(session_id, None)
            if state is None:
                return None

        duration_sec = state.elapsed_seconds()
        completed_at = datetime.now(timezone.utc)

        if state.exercise_name == "plank" and state.workout_mode == "trainer":
            effective_reps = int(round(state.hold_seconds))
        else:
            effective_reps = state.completed_reps

        reached_target = (
            state.target_value is not None and effective_reps >= state.target_value
        )
        final_status = "completed" if (reached_target or state.status == "completed") else "stopped_early"

        avg_rep_dur: Optional[float] = None
        if len(state.rep_timestamps) >= 2:
            diffs = [
                state.rep_timestamps[i] - state.rep_timestamps[i - 1]
                for i in range(1, len(state.rep_timestamps))
            ]
            avg_rep_dur = round(sum(diffs) / len(diffs), 2)

        return SessionFinalizeResponse(
            session_id=state.session_id,
            user_id=state.user_id,
            exercise_name=state.exercise_name,
            workout_mode=state.workout_mode,
            workout_speed=state.workout_speed,
            target_value=state.target_value,
            completed_reps=effective_reps,
            duration_seconds=duration_sec,
            estimated_calories=state.estimate_calories(duration_sec),
            calories_is_estimate=True,
            status=final_status,
            posture_score=state.posture_score(),
            posture_warnings_count=state.posture_warnings_count,
            feedback_summary=dict(state.feedback_summary),
            average_rep_duration_sec=avg_rep_dur,
            recognized_voice_counts=list(state.recognized_voice_counts),
            started_at=state.started_at,
            completed_at=completed_at,
        )


session_manager = SessionManager()
