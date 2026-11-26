from typing import Dict, Iterable, Tuple
import numpy as np


def calculate_angle(
    a: Tuple[float, float],
    b: Tuple[float, float],
    c: Tuple[float, float],
) -> float:
    """Calculate the interior angle (0-180 degrees) at vertex b formed by points a-b-c."""
    pa = np.array(a, dtype=np.float32)
    pb = np.array(b, dtype=np.float32)
    pc = np.array(c, dtype=np.float32)

    ba = pa - pb
    bc = pc - pb

    norm_ba = np.linalg.norm(ba)
    norm_bc = np.linalg.norm(bc)
    if norm_ba < 1e-6 or norm_bc < 1e-6:
        return 0.0

    cosine = float(np.dot(ba, bc) / (norm_ba * norm_bc))
    cosine = float(np.clip(cosine, -1.0, 1.0))
    return float(np.degrees(np.arccos(cosine)))


def midpoint(a: Tuple[float, float], b: Tuple[float, float]) -> Tuple[float, float]:
    return ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5)


def landmarks_visible(
    landmarks: Dict[int, Dict[str, float]],
    indices: Iterable[int],
    min_visibility: float = 0.55,
) -> bool:
    return all(
        idx in landmarks and landmarks[idx]["visibility"] >= min_visibility
        for idx in indices
    )
