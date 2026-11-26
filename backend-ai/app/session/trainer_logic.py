import time
from typing import Optional

from app.config import SPEED_PRESETS
from app.session.session_manager import WorkoutSessionState


class TrainerModeController:
    """
    Controls Trainer Mode pacing cues, Plank countdown calculations,
    and target-achievement auto-completion without ever altering rep counts.
    """

    def __init__(self, session: WorkoutSessionState) -> None:
        self.session = session
        speed_key = session.workout_speed or "medium"
        self.preset = SPEED_PRESETS.get(speed_key, SPEED_PRESETS["medium"])
        self.last_pace_cue_at: float = time.monotonic()

    def remaining_target(self) -> Optional[int]:
        if self.session.target_value is None:
            return None
        if self.session.exercise_name == "plank":
            return max(0, int(self.session.target_value - int(self.session.hold_seconds)))
        return max(0, self.session.target_value - self.session.completed_reps)

    def check_target_reached(self) -> bool:
        if self.session.workout_mode != "trainer" or self.session.target_value is None:
            return False
        if self.session.exercise_name == "plank":
            return self.session.hold_seconds >= float(self.session.target_value)
        return self.session.completed_reps >= self.session.target_value

    def get_pace_instruction(self, pose_detected: bool) -> Optional[str]:
        """Returns an optional speed-tailored pace cue without affecting rep counts."""
        if self.session.workout_mode != "trainer" or not pose_detected:
            return None

        now = time.monotonic()
        if (now - self.last_pace_cue_at) < self.preset["pace_cue_interval_sec"]:
            return None

        if self.session.exercise_name == "plank":
            rem = self.remaining_target()
            if rem is not None and rem > 0 and self.session.last_posture_ok:
                self.last_pace_cue_at = now
                return f"Hold steady, {rem} seconds remaining."
            return None

        last_rep_time = (
            self.session.rep_timestamps[-1]
            if self.session.rep_timestamps
            else self.session.start_monotonic
        )
        idle_for = now - last_rep_time
        if idle_for >= self.preset["target_rep_seconds"] * 1.8:
            self.last_pace_cue_at = now
            speed = self.session.workout_speed or "medium"
            if speed == "low":
                return "Take your time with slow, controlled reps."
            if speed == "high":
                return "Pick up the pace! Keep driving through your reps."
            return "Keep a steady rhythm!"
        return None
