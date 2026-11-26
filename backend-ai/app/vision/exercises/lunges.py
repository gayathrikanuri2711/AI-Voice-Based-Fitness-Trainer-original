from typing import Dict

from app.vision.exercises.base import BaseExerciseAnalyzer, ExerciseAnalysisResult
from app.vision.geometry import landmarks_visible


class LungeAnalyzer(BaseExerciseAnalyzer):
    def __init__(self) -> None:
        super().__init__("lunges")
        self.stage = "up"
        self._min_knee_reached = 180.0

    def analyze(
        self,
        landmarks: Dict[int, Dict[str, float]],
        dt_seconds: float,
        count_reps: bool = True,
    ) -> ExerciseAnalysisResult:
        left_ok = landmarks_visible(landmarks, [11, 23, 25, 27], self.min_vis)
        right_ok = landmarks_visible(landmarks, [12, 24, 26, 28], self.min_vis)
        if not (left_ok and right_ok):
            return ExerciseAnalysisResult(
                stage=self.stage,
                posture_ok=False,
                feedback="Keep both legs and your torso visible to the camera.",
            )

        left_knee = self.angle_of(landmarks, 23, 25, 27)
        right_knee = self.angle_of(landmarks, 24, 26, 28)
        lead_knee = min(left_knee, right_knee)

        # Torso upright alignment relative to vertical (shoulder -> hip -> knee)
        left_torso = self.angle_of(landmarks, 11, 23, 25)
        right_torso = self.angle_of(landmarks, 12, 24, 26)
        torso_angle = max(left_torso, right_torso)

        posture_ok = True
        feedback = "Excellent form!"

        if torso_angle < self.cfg["min_torso_upright_angle"] and lead_knee < 140.0:
            posture_ok = False
            feedback = "Keep your back straight."

        rep_inc = 0
        prev_stage = self.stage

        if lead_knee <= self.cfg["down_knee_angle"]:
            self.confirm_stage("down")
            self._min_knee_reached = min(self._min_knee_reached, lead_knee)
        elif left_knee >= self.cfg["up_knee_angle"] and right_knee >= self.cfg["up_knee_angle"]:
            if prev_stage == "down":
                new_stage = self.confirm_stage("up")
                if new_stage == "up" and count_reps:
                    rep_inc = 1
                self._min_knee_reached = 180.0
            else:
                if self._min_knee_reached < 145.0 and self._min_knee_reached > self.cfg["down_knee_angle"]:
                    posture_ok = False
                    feedback = "Go a little lower."
                self._min_knee_reached = 180.0
        else:
            self._min_knee_reached = min(self._min_knee_reached, lead_knee)

        return ExerciseAnalysisResult(
            rep_increment=rep_inc,
            stage=self.stage,
            posture_ok=posture_ok,
            feedback=feedback,
            primary_angle=round(lead_knee, 1),
        )
