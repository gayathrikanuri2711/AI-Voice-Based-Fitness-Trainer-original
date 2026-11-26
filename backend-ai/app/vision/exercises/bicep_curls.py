from typing import Dict

from app.vision.exercises.base import BaseExerciseAnalyzer, ExerciseAnalysisResult


class BicepCurlAnalyzer(BaseExerciseAnalyzer):
    def __init__(self) -> None:
        super().__init__("bicep_curls")
        self.stage = "down"

    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        picked = self.pick_best_side(landmarks, [11, 13, 15, 23], [12, 14, 16, 24])
        if picked is None:
            return ExerciseAnalysisResult(
                stage=self.stage,
                posture_ok=False,
                feedback="Keep your shoulder, elbow, wrist, and hip visible.",
            )

        _, (sh, el, wr, hip) = picked
        elbow_angle = self.angle_of(landmarks, sh, el, wr)
        upper_arm_swing = self.angle_of(landmarks, hip, sh, el)

        posture_ok = True
        feedback = "Excellent form!"

        if upper_arm_swing > self.cfg["max_upper_arm_swing_deg"]:
            posture_ok = False
            feedback = "Keep your elbows steady at your sides."

        rep_inc = 0
        prev_stage = self.stage

        if elbow_angle >= self.cfg["extend_elbow_angle"]:
            self.confirm_stage("down")
        elif elbow_angle <= self.cfg["curl_elbow_angle"]:
            if prev_stage == "down":
                new_stage = self.confirm_stage("up")
                if new_stage == "up" and count_reps:
                    rep_inc = 1

        return ExerciseAnalysisResult(
            rep_increment=rep_inc,
            stage=self.stage,
            posture_ok=posture_ok,
            feedback=feedback,
            primary_angle=round(elbow_angle, 1),
        )
