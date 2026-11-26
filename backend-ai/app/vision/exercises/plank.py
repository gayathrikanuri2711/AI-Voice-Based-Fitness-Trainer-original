from typing import Dict

from app.vision.exercises.base import BaseExerciseAnalyzer, ExerciseAnalysisResult


class PlankAnalyzer(BaseExerciseAnalyzer):
    def __init__(self) -> None:
        super().__init__("plank")
        self.stage = "waiting"

    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        picked = self.pick_best_side(landmarks, [11, 13, 23, 27], [12, 14, 24, 28])
        if picked is None:
            self.stage = "waiting"
            return ExerciseAnalysisResult(
                hold_delta_sec=0.0,
                stage=self.stage,
                posture_ok=False,
                feedback="Position yourself sideways so shoulders, hips, and ankles are visible.",
            )

        _, (sh, _el, hip, ank) = picked
        body_align = self.angle_of(landmarks, sh, hip, ank)

        sh_pt = self._pt(landmarks, sh)
        ank_pt = self._pt(landmarks, ank)
        dx = abs(sh_pt[0] - ank_pt[0])
        dy = abs(sh_pt[1] - ank_pt[1])
        is_horizontal = dx > dy * 1.15

        aligned = (
            self.cfg["min_body_alignment_angle"]
            <= body_align
            <= self.cfg["max_body_alignment_angle"]
        )

        if not is_horizontal:
            self.stage = "waiting"
            return ExerciseAnalysisResult(
                hold_delta_sec=0.0,
                stage=self.stage,
                posture_ok=False,
                feedback="Get into plank position horizontally.",
                primary_angle=round(body_align, 1),
            )

        if aligned:
            self.stage = "hold"
            return ExerciseAnalysisResult(
                hold_delta_sec=max(0.0, dt_seconds),
                stage=self.stage,
                posture_ok=True,
                feedback="Excellent form!",
                primary_angle=round(body_align, 1),
            )

        self.stage = "adjust"
        return ExerciseAnalysisResult(
            hold_delta_sec=0.0,
            stage=self.stage,
            posture_ok=False,
            feedback="Maintain your body alignment.",
            primary_angle=round(body_align, 1),
        )
