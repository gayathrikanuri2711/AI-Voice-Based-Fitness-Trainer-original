import asyncio
import base64
import hashlib
import hmac
import json
import time
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import POSE_CONFIG, settings
from app.models.schemas import (
    HealthResponse,
    SessionFinalizeResponse,
    SessionInitRequest,
    SessionInitResponse,
)
from app.session.session_manager import session_manager
from app.session.trainer_logic import TrainerModeController
from app.vision.exercises.factory import create_exercise_analyzer
from app.vision.pose_detector import SKELETON_CONNECTIONS, PoseDetector
from app.voice.speech_recognizer import SessionSpeechRecognizer
from app.voice.voice_coach import VoiceCoach

app = FastAPI(
    title="PulseAI Fitness Trainer - AI Backend",
    version="1.0.0",
    description="Computer vision pose estimation, exercise logic, speech recognition, and voice coaching service.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.client_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_internal_secret(x_internal_secret: str = Header(default="")) -> None:
    if not settings.internal_secret or x_internal_secret != settings.internal_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service secret.",
        )


def verify_ws_token(session_id: str, user_id: int, token: str) -> bool:
    if not settings.internal_secret or not token:
        return False
    expected = hmac.new(
        settings.internal_secret.encode("utf-8"),
        f"{session_id}:{user_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, token)


@app.get("/ai/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="backend-ai",
        active_sessions=session_manager.active_count(),
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.post(
    "/ai/sessions/init",
    response_model=SessionInitResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def init_session(payload: SessionInitRequest) -> SessionInitResponse:
    session_manager.create_session(payload)
    return SessionInitResponse(
        success=True,
        session_id=payload.session_id,
        ws_path=f"/ws/workout/{payload.session_id}",
        status="ready",
    )


@app.post(
    "/ai/sessions/{session_id}/finalize",
    response_model=SessionFinalizeResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def finalize_session(session_id: str) -> SessionFinalizeResponse:
    summary = session_manager.finalize_session(session_id)
    if summary is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Workout session '{session_id}' was not found.",
        )
    return summary


@app.websocket("/ws/workout/{session_id}")
async def workout_websocket(
    websocket: WebSocket,
    session_id: str,
    token: str = Query(default=""),
) -> None:
    session = session_manager.get_session(session_id)
    if session is None or not verify_ws_token(session_id, session.user_id, token):
        await websocket.close(code=4001)
        return

    await websocket.accept()
    detector = PoseDetector()
    analyzer = create_exercise_analyzer(session.exercise_name)
    trainer_ctrl = TrainerModeController(session) if session.workout_mode == "trainer" else None
    speech_recognizer = SessionSpeechRecognizer() if session.workout_mode == "user" else None
    audio_queue: asyncio.Queue = asyncio.Queue(maxsize=32)
    min_frame_interval = 1.0 / max(1, POSE_CONFIG["target_fps"])
    last_processed_at = 0.0

    voice_coach = VoiceCoach(
        exercise_name=session.exercise_name,
        workout_mode=session.workout_mode,
        target_value=session.target_value,
        emit_callback=websocket.send_json,
    )
    await voice_coach.start()

    async def voice_worker() -> None:
        if speech_recognizer is None:
            return
        while True:
            item = await audio_queue.get()
            if item is None:
                break
            kind, payload_data = item
            transcript = None
            if kind == "pcm":
                transcript = await asyncio.to_thread(
                    speech_recognizer.process_pcm_chunk, payload_data
                )
            elif kind == "text":
                transcript = payload_data

            if transcript:
                update = session.apply_voice_transcript(transcript)
                await websocket.send_json({"type": "voice_update", **update})
                if update.get("accepted"):
                    voice_coach.on_progress(
                        current_count=session.completed_reps,
                        posture_ok=session.last_posture_ok,
                        posture_feedback=session.last_feedback_text,
                    )

    voice_task = asyncio.create_task(voice_worker()) if speech_recognizer is not None else None

    await websocket.send_json(
        {
            "type": "session_ready",
            "session_id": session_id,
            "exercise_name": session.exercise_name,
            "workout_mode": session.workout_mode,
            "workout_speed": session.workout_speed,
            "target_value": session.target_value,
            "vosk_available": speech_recognizer.available if speech_recognizer else False,
            "connections": SKELETON_CONNECTIONS,
        }
    )

    try:
        while True:
            message = await websocket.receive()

            if message.get("type") == "websocket.disconnect":
                break

            frame_bytes = None
            if message.get("bytes") is not None:
                frame_bytes = message["bytes"]
            elif message.get("text") is not None:
                try:
                    data = json.loads(message["text"])
                except json.JSONDecodeError:
                    continue

                msg_type = data.get("type")
                if msg_type == "control":
                    action = data.get("action")
                    if action == "pause":
                        session.is_paused = True
                        session.status = "paused"
                    elif action == "resume":
                        session.is_paused = False
                        session.status = "active"
                    elif action == "stop":
                        session.status = "stopped_early"
                        await websocket.send_json(
                            {
                                "type": "session_stopped",
                                "session_id": session_id,
                            }
                        )
                        break
                    continue
                elif msg_type == "audio_pcm" and speech_recognizer is not None and data.get("audio"):
                    try:
                        pcm_bytes = base64.b64decode(data["audio"])
                        if not audio_queue.full():
                            audio_queue.put_nowait(("pcm", pcm_bytes))
                    except Exception:
                        pass
                    continue
                elif msg_type == "voice_transcript" and speech_recognizer is not None:
                    transcript = str(data.get("transcript") or "").strip()
                    if transcript and not audio_queue.full():
                        audio_queue.put_nowait(("text", transcript))
                    continue
                elif msg_type == "frame" and data.get("image"):
                    raw_b64 = data["image"].split(",")[-1]
                    try:
                        frame_bytes = base64.b64decode(raw_b64)
                    except Exception:
                        frame_bytes = None

            if frame_bytes is None or session.is_paused:
                continue

            now = time.monotonic()
            dt_seconds = (now - last_processed_at) if last_processed_at > 0 else min_frame_interval
            if (now - last_processed_at) < min_frame_interval:
                # Throttle frame inference to avoid redundant CPU load
                continue
            last_processed_at = now

            pose_result = await asyncio.to_thread(detector.process_jpeg_bytes, frame_bytes)
            pose_detected = pose_result["pose_detected"]
            primary_angle = None
            pace_cue = None

            if pose_detected:
                analysis = analyzer.analyze(
                    pose_result["landmarks"],
                    dt_seconds=min(dt_seconds, 0.5),
                    count_reps=(session.workout_mode == "trainer"),
                )
                session.apply_pose_analysis(analysis)
                primary_angle = analysis.primary_angle
                if trainer_ctrl is not None:
                    pace_cue = trainer_ctrl.get_pace_instruction(pose_detected=True)

                current_count = (
                    int(session.hold_seconds)
                    if session.exercise_name == "plank" and session.workout_mode == "trainer"
                    else session.completed_reps
                )
                voice_coach.on_progress(
                    current_count=current_count,
                    posture_ok=session.last_posture_ok,
                    posture_feedback=session.last_feedback_text,
                    pace_cue=pace_cue,
                )
            else:
                session.last_posture_ok = False
                session.last_feedback_text = (
                    "Step back so your full body is visible to the camera."
                )

            target_reached = trainer_ctrl.check_target_reached() if trainer_ctrl else False
            if target_reached:
                session.status = "completed"

            remaining_value = trainer_ctrl.remaining_target() if trainer_ctrl else None

            await websocket.send_json(
                {
                    "type": "telemetry",
                    "session_id": session_id,
                    "exercise_name": session.exercise_name,
                    "workout_mode": session.workout_mode,
                    "workout_speed": session.workout_speed,
                    "target_value": session.target_value,
                    "remaining_value": remaining_value,
                    "completed_reps": session.completed_reps,
                    "hold_seconds": round(session.hold_seconds, 1),
                    "stage": session.stage,
                    "primary_angle": primary_angle,
                    "pace_cue": pace_cue,
                    "duration_seconds": session.elapsed_seconds(),
                    "estimated_calories": session.estimate_calories(),
                    "calories_is_estimate": True,
                    "status": session.status,
                    "pose_detected": pose_detected,
                    "posture_ok": session.last_posture_ok,
                    "posture_feedback": session.last_feedback_text,
                    "posture_score": session.posture_score(),
                    "last_voice_transcript": session.last_voice_transcript,
                    "last_voice_status": session.last_voice_status,
                    "landmarks": pose_result["overlay_landmarks"],
                }
            )

            if target_reached:
                await voice_coach.notify_completion()
                await websocket.send_json(
                    {
                        "type": "session_completed",
                        "session_id": session_id,
                        "reason": "target_reached",
                        "completed_reps": (
                            int(round(session.hold_seconds))
                            if session.exercise_name == "plank"
                            else session.completed_reps
                        ),
                        "duration_seconds": session.elapsed_seconds(),
                        "estimated_calories": session.estimate_calories(),
                    }
                )
                break
    except WebSocketDisconnect:
        pass
    finally:
        await voice_coach.stop()
        if voice_task is not None:
            try:
                audio_queue.put_nowait(None)
            except asyncio.QueueFull:
                pass
            await voice_task
        detector.close()
