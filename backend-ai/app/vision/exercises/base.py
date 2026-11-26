from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from app.config import POSE_CONFIG
from app.vision.geometry import calculate_angle, landmarks_visible


@dataclass
class ExerciseAnalysisResult:
    rep_increment: int = 0
    hold_delta_sec: float = 0.0
    stage: str = "ready"
    posture_ok: bool = True
    feedback: str = "Excellent form!"
    primary_angle: Optional[float] = None


class BaseExerciseAnalyzer(ABC):
    """Base class for pose-based exercise state machines and posture monitors."""

    def __init__(self, exercise_key: str) -> None:
        self.exercise_key = exercise_key
        self.cfg = POSE_CONFIG[exercise_key]
        self.min_vis = POSE_CONFIG["min_landmark_visibility"]
        self.stage: str = "ready"
        self._pending_stage: Optional[str] = None
        self._pending_frames: int = 0

    def _pt(self, landmarks: Dict[int, Dict[str, float]], idx: int) -> Tuple[float, float]:
        lm = landmarks[idx]
        return (lm["x"], lm["y"])

    def pick_best_side(
        self,
        landmarks: Dict[int, Dict[str, float]],
        left_indices: List[int],
        right_indices: List[int],
    ) -> Optional[Tuple[str, List[int]]]:
        left_ok = landmarks_visible(landmarks, left_indices, self.min_vis)
        right_ok = landmarks_visible(landmarks, right_indices, self.min_vis)
        if not left_ok and not right_ok:
            return None
        if left_ok and not right_ok:
            return ("left", left_indices)
        if right_ok and not left_ok:
            return ("right", right_indices)

        left_score = sum(landmarks[i]["visibility"] for i in left_indices)
        right_score = sum(landmarks[i]["visibility"] for i in right_indices)
        return ("left", left_indices) if left_score >= right_score else ("right", right_indices)

    def confirm_stage(self, next_stage: str, min_frames: int = 2) -> str:
        """Debounces stage transitions to avoid jitter double counting."""
        if next_stage == self.stage:
            self._pending_stage = None
            self._pending_frames = 0
            return self.stage

        if self._pending_stage == next_stage:
            self._pending_frames += 1
        else:
            self._pending_stage = next_stage
            self._pending_frames = 1

        if self._pending_frames >= min_frames:
            self.stage = next_stage
            self._pending_stage = None
            self._pending_frames = 0
        return self.stage

    def angle_of(
        self,
        landmarks: Dict[int, Dict[str, float]],
        a_idx: int,
        b_idx: int,
        c_idx: int,
    ) -> float:
        return calculate_angle(
            self._pt(landmarks, a_idx),
            self._pt(landmarks, b_idx),
            self._pt(landmarks, c_idx),
        )

    @abstractmethod
    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        raise NotImplementedError
