import re
import time
from typing import Optional, Tuple

_UNITS = {
    "zero": 0,
    "one": 1,
    "won": 1,
    "two": 2,
    "to": 2,
    "too": 2,
    "three": 3,
    "tree": 3,
    "four": 4,
    "for": 4,
    "fore": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "ate": 8,
    "nine": 9,
    "ten": 10,
    "tin": 10,
    "eleven": 11,
    "twelve": 12,
    "thirteen": 13,
    "fourteen": 14,
    "fifteen": 15,
    "sixteen": 16,
    "seventeen": 17,
    "eighteen": 18,
    "nineteen": 19,
}

_TENS = {
    "twenty": 20,
    "thirty": 30,
    "forty": 40,
    "fourty": 40,
    "fifty": 50,
    "sixty": 60,
    "seventy": 70,
    "eighty": 80,
    "ninety": 90,
}

_MAX_VALID_REP = 500
_MAX_SINGLE_STEP_JUMP = 5


def extract_spoken_number(transcript: str) -> Optional[int]:
    """
    Extract an integer repetition count from recognized speech text.
    Supports numeric digits ('12'), compound words ('twenty three'),
    and common speech-to-text homophones ('to'/'too' -> 2, 'for' -> 4, 'ate' -> 8).
    """
    if not transcript or not transcript.strip():
        return None

    cleaned = re.sub(r"[^a-z0-9\s-]", " ", transcript.lower()).replace("-", " ")
    tokens = [tok for tok in cleaned.split() if tok]
    if not tokens:
        return None

    # Prefer explicit digits if present (take the last valid number spoken)
    digit_matches = re.findall(r"\b\d+\b", cleaned)
    if digit_matches:
        val = int(digit_matches[-1])
        if 1 <= val <= _MAX_VALID_REP:
            return val

    # Parse English number phrases right-to-left or sequentially
    found_numbers = []
    current = 0
    in_number = False

    for tok in tokens:
        if tok in _UNITS:
            current += _UNITS[tok]
            in_number = True
        elif tok in _TENS:
            current += _TENS[tok]
            in_number = True
        elif tok == "hundred" and in_number:
            current = max(1, current) * 100
        elif tok == "and" and in_number:
            continue
        else:
            if in_number:
                found_numbers.append(current)
                current = 0
                in_number = False

    if in_number:
        found_numbers.append(current)

    valid = [n for n in found_numbers if 1 <= n <= _MAX_VALID_REP]
    return valid[-1] if valid else None


def validate_rep_count(
    candidate: Optional[int],
    current_reps: int,
    last_accepted_at: float,
    min_repeat_cooldown_sec: float = 1.0,
) -> Tuple[bool, str]:
    """
    Validates a parsed spoken number against the current repetition count
    to reject misrecognized jumps, regressions, or duplicate echo triggers.
    """
    if candidate is None:
        return (False, "No valid number detected.")

    if candidate < 1 or candidate > _MAX_VALID_REP:
        return (False, f"Ignored out-of-range count ({candidate}).")

    now = time.monotonic()
    if candidate == current_reps and (now - last_accepted_at) < min_repeat_cooldown_sec:
        return (False, f"Ignored duplicate count ({candidate}).")

    if candidate < current_reps:
        return (False, f"Ignored lower count ({candidate} < {current_reps}).")

    if candidate == current_reps:
        return (False, f"Count already at {current_reps}.")

    if (candidate - current_reps) > _MAX_SINGLE_STEP_JUMP:
        return (
            False,
            f"Ignored noisy jump ({current_reps} -> {candidate}); say the next rep count.",
        )

    return (True, f"Updated count to {candidate}.")
