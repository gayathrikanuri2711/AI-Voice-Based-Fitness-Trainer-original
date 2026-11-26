from typing import Dict

from app.vision.exercises.base import BaseExerciseAnalyzer, ExerciseAnalysisResult


class PushupAnalyzer(BaseExerciseAnalyzer):
    def __init__(self) -> None:
        super().__init__("pushups")
        self.stage = "up"
        self._lowest_elbow = 180.0

    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        # Left: 11-shoulder, 13-elbow, 15-wrist, 23-hip, 27-ankle
        # Right: 12-shoulder, 14-elbow, 16-wrist, 24-hip, 28-ankle
        picked = self.pick_best_side(landmarks, [11, 13, 15, 23, 27], [12, 14, 16, 24, 28])
        if picked is None:
            return ExerciseAnalysisResult(
                stage=self.stage,
                posture_ok=False,
                feedback="Position your full body sideways so arms, hips, and ankles are visible.",
            )

        _, (sh, el, wr, hip, ank) = picked
        elbow_angle = self.angle_of(landmarks, sh, el, wr)
        body_align = self.angle_of(landmarks, sh, hip, ank)

        posture_ok = True
        feedback = "Excellent form!"

        if body_align < self.cfg["min_hip_alignment_angle"]:
            posture_ok = False
            feedback = "Keep your back straight."

        rep_inc = 0
        prev_stage = self.stage

        if elbow_angle <= self.cfg["down_elbow_angle"]:
            self.confirm_stage("down")
            self._lowest_elbow = min(self._lowest_elbow, elbow_angle)
        elif elbow_angle >= self.cfg["up_elbow_angle"]:
            if prev_stage == "down":
                new_stage = self.confirm_stage("up")
                if new_stage == "up" and count_reps:
                    rep_inc = 1
                self._lowest_elbow = 180.0
            else:
                # Partial dip check: bent elbows slightly but not deep enough
                if self._lowest_elbow < 140.0 and self._lowest_elbow > self.cfg["down_elbow_angle"]:
                    feedback = "Go a little lower."
                    posture_ok = False
                self._lowest_elbow = 180.0
        else:
            self._lowest_elbow = min(self._lowest_elbow, elbow_angle)

        return ExerciseAnalysisResult(
            rep_increment=rep_inc,
            stage=self.stage,
            posture_ok=posture_ok,
            feedback=feedback,
            primary_angle=round(elbow_angle, 1),
        )
