from typing import Dict

from app.vision.exercises.base import BaseExerciseAnalyzer, ExerciseAnalysisResult


class SquatAnalyzer(BaseExerciseAnalyzer):
    def __init__(self) -> None:
        super().__init__("squats")
        self.stage = "up"
        self._min_knee_reached = 180.0

    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        picked = self.pick_best_side(landmarks, [11, 23, 25, 27], [12, 24, 26, 28])
        if picked is None:
            return ExerciseAnalysisResult(
                stage=self.stage,
                posture_ok=False,
                feedback="Step back so your shoulders, hips, knees, and ankles are visible.",
            )

        _, (sh, hip, knee, ank) = picked
        knee_angle = self.angle_of(landmarks, hip, knee, ank)
        torso_angle = self.angle_of(landmarks, sh, hip, knee)

        posture_ok = True
        feedback = "Excellent form!"

        if torso_angle < self.cfg["min_back_hip_angle"]:
            posture_ok = False
            feedback = "Keep your back straight."

        rep_inc = 0
        prev_stage = self.stage

        if knee_angle <= self.cfg["down_knee_angle"]:
            self.confirm_stage("down")
            self._min_knee_reached = min(self._min_knee_reached, knee_angle)
        elif knee_angle >= self.cfg["up_knee_angle"]:
            if prev_stage == "down":
                new_stage = self.confirm_stage("up")
                if new_stage == "up" and count_reps:
                    rep_inc = 1
                self._min_knee_reached = 180.0
            else:
                if self._min_knee_reached < 145.0 and self._min_knee_reached > self.cfg["down_knee_angle"]:
                    posture_ok = False
                    feedback = "Bend your knees a little more."
                self._min_knee_reached = 180.0
        else:
            self._min_knee_reached = min(self._min_knee_reached, knee_angle)

        return ExerciseAnalysisResult(
            rep_increment=rep_inc,
            stage=self.stage,
            posture_ok=posture_ok,
            feedback=feedback,
            primary_angle=round(knee_angle, 1),
        )
