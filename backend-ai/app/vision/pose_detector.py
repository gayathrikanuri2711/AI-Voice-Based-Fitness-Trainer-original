from typing import Any, Dict, List, Optional, Tuple
import cv2
import mediapipe as mp
import numpy as np

from app.config import POSE_CONFIG

mp_pose = mp.solutions.pose

# Subset of body skeleton connections for lightweight overlay rendering
SKELETON_CONNECTIONS: List[Tuple[int, int]] = [
    (11, 12),  # shoulders
    (11, 13), (13, 15),  # left arm
    (12, 14), (14, 16),  # right arm
    (11, 23), (12, 24),  # torso sides
    (23, 24),  # hips
    (23, 25), (25, 27), (27, 31),  # left leg
    (24, 26), (26, 28), (28, 32),  # right leg
]


class PoseDetector:
    """Thread-safe MediaPipe Pose wrapper for JPEG frame inference."""

    def __init__(self) -> None:
        self._pose = mp_pose.Pose(
            static_image_mode=False,
            model_complexity=1,
            smooth_landmarks=True,
            enable_segmentation=False,
            min_detection_confidence=POSE_CONFIG["min_detection_confidence"],
            min_tracking_confidence=POSE_CONFIG["min_tracking_confidence"],
        )

    def process_jpeg_bytes(self, jpeg_bytes: bytes) -> Dict[str, Any]:
        np_arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
        bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if bgr is None:
            return {"pose_detected": False, "landmarks": {}, "overlay_landmarks": []}

        # Cap max width at 640px to keep inference fast and consistent
        height, width = bgr.shape[:2]
        if width > 640:
            scale = 640.0 / width
            bgr = cv2.resize(bgr, (640, int(height * scale)), interpolation=cv2.INTER_AREA)

        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        rgb.flags.writeable = False
        results = self._pose.process(rgb)

        if not results.pose_landmarks:
            return {"pose_detected": False, "landmarks": {}, "overlay_landmarks": []}

        landmarks_dict: Dict[int, Dict[str, float]] = {}
        overlay_landmarks: List[Dict[str, float]] = []

        for idx, lm in enumerate(results.pose_landmarks.landmark):
            entry = {
                "id": idx,
                "x": round(float(lm.x), 4),
                "y": round(float(lm.y), 4),
                "z": round(float(lm.z), 4),
                "visibility": round(float(lm.visibility), 3),
            }
            landmarks_dict[idx] = entry
            if idx >= 11:  # Body landmarks (shoulders down to feet) for clean UI overlay
                overlay_landmarks.append(
                    {
                        "id": idx,
                        "x": entry["x"],
                        "y": entry["y"],
                        "visibility": entry["visibility"],
                    }
                )

        return {
            "pose_detected": True,
            "landmarks": landmarks_dict,
            "overlay_landmarks": overlay_landmarks,
        }

    def close(self) -> None:
        self._pose.close()
