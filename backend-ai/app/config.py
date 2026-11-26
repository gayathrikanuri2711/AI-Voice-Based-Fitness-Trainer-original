import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    ai_host: str = os.getenv("AI_HOST", "0.0.0.0")
    ai_port: int = int(os.getenv("AI_PORT", "8000"))
    client_origin: str = os.getenv("CLIENT_ORIGIN", "http://localhost:5173")
    internal_secret: str = os.getenv("AI_INTERNAL_SECRET", "")
    vosk_model_path: str = os.getenv("VOSK_MODEL_PATH", "models_data/vosk-model-small-en-us-0.15")


settings = Settings()

# Configurable pose & exercise thresholds
POSE_CONFIG = {
    "min_detection_confidence": 0.6,
    "min_tracking_confidence": 0.6,
    "min_landmark_visibility": 0.55,
    "target_fps": 15,
    "pushups": {
        "down_elbow_angle": 95.0,
        "up_elbow_angle": 160.0,
        "min_hip_alignment_angle": 150.0,
    },
    "squats": {
        "down_knee_angle": 100.0,
        "up_knee_angle": 165.0,
        "min_back_hip_angle": 65.0,
    },
    "lunges": {
        "down_knee_angle": 110.0,
        "up_knee_angle": 165.0,
        "min_torso_upright_angle": 140.0,
    },
    "bicep_curls": {
        "curl_elbow_angle": 55.0,
        "extend_elbow_angle": 155.0,
        "max_upper_arm_swing_deg": 35.0,
    },
    "plank": {
        "min_body_alignment_angle": 155.0,
        "max_body_alignment_angle": 195.0,
    },
}

SPEED_PRESETS = {
    "low": {"target_rep_seconds": 4.0, "pace_cue_interval_sec": 8.0, "met_factor": 0.9},
    "medium": {"target_rep_seconds": 2.5, "pace_cue_interval_sec": 6.0, "met_factor": 1.0},
    "high": {"target_rep_seconds": 1.6, "pace_cue_interval_sec": 4.5, "met_factor": 1.15},
}

EXERCISE_MET = {
    "pushups": 6.0,
    "squats": 5.5,
    "lunges": 5.5,
    "bicep_curls": 3.8,
    "plank": 3.5,
}
