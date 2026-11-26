from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

ExerciseName = Literal["pushups", "squats", "lunges", "bicep_curls", "plank"]
WorkoutMode = Literal["trainer", "user"]
WorkoutSpeed = Literal["low", "medium", "high"]


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "backend-ai"
    active_sessions: int = 0
    timestamp: str


class SessionInitRequest(BaseModel):
    session_id: str = Field(..., min_length=8, max_length=64)
    user_id: int = Field(..., gt=0)
    exercise_name: ExerciseName
    workout_mode: WorkoutMode
    workout_speed: Optional[WorkoutSpeed] = "medium"
    target_value: Optional[int] = Field(default=None, ge=1, le=1000)
    user_weight_kg: float = Field(default=70.0, ge=20.0, le=350.0)


class SessionInitResponse(BaseModel):
    success: bool = True
    session_id: str
    ws_path: str
    status: str = "ready"


class SessionFinalizeResponse(BaseModel):
    success: bool = True
    session_id: str
    user_id: int
    exercise_name: ExerciseName
    workout_mode: WorkoutMode
    workout_speed: Optional[WorkoutSpeed]
    target_value: Optional[int]
    completed_reps: int
    duration_seconds: int
    estimated_calories: float
    calories_is_estimate: bool = True
    status: Literal["completed", "stopped_early"]
    posture_score: float
    posture_warnings_count: int
    feedback_summary: Dict[str, int]
    average_rep_duration_sec: Optional[float]
    recognized_voice_counts: List[int]
    started_at: datetime
    completed_at: datetime
