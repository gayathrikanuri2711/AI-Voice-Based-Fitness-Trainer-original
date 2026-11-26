from app.models.schemas import ExerciseName
from app.vision.exercises.base import BaseExerciseAnalyzer
from app.vision.exercises.bicep_curls import BicepCurlAnalyzer
from app.vision.exercises.lunges import LungeAnalyzer
from app.vision.exercises.plank import PlankAnalyzer
from app.vision.exercises.pushups import PushupAnalyzer
from app.vision.exercises.squats import SquatAnalyzer

_ANALYZER_MAP = {
    "pushups": PushupAnalyzer,
    "squats": SquatAnalyzer,
    "lunges": LungeAnalyzer,
    "bicep_curls": BicepCurlAnalyzer,
    "plank": PlankAnalyzer,
}


def create_exercise_analyzer(exercise_name: ExerciseName) -> BaseExerciseAnalyzer:
    cls = _ANALYZER_MAP.get(exercise_name)
    if cls is None:
        raise ValueError(f"Unsupported exercise: {exercise_name}")
    return cls()
