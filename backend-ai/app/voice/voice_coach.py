import asyncio
import base64
import os
import tempfile
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Dict, Optional

from app.models.schemas import ExerciseName, WorkoutMode

_EXERCISE_INSTRUCTIONS: Dict[ExerciseName, str] = {
    "pushups": "Get into a high plank position with your hands shoulder-width apart and keep your back straight.",
    "squats": "Stand with your feet shoulder-width apart and bend your knees until your thighs are parallel.",
    "lunges": "Step one leg forward, keep your torso upright, and lower both knees smoothly.",
    "bicep_curls": "Keep your elbows tucked at your sides and curl smoothly without swinging your arms.",
    "plank": "Hold a straight line from your shoulders through your hips to your ankles.",
}

_MOTIVATION_MESSAGES = [
    "Excellent! Keep going!",
    "Great form, stay strong!",
    "You are doing awesome, keep pushing!",
]


class Priority:
    CRITICAL = 1
    HIGH = 2
    MEDIUM = 3
    LOW = 4


@dataclass(order=True)
class QueuedCue:
    priority: int
    seq: int
    category: str = field(compare=False)
    text: str = field(compare=False)
    created_at: float = field(compare=False, default_factory=time.monotonic)


class OfflineTtsSynthesizer:
    """
    Thread-safe offline pyttsx3 WAV synthesizer with in-memory phrase caching
    so repeated workout cues incur zero synthesis delay.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cache: Dict[str, str] = {}

    def synthesize_base64(self, text: str) -> Optional[str]:
        with self._lock:
            if text in self._cache:
                return self._cache[text]

            tmp_path = os.path.join(
                tempfile.gettempdir(), f"pulseai_tts_{uuid.uuid4().hex}.wav"
            )
            try:
                try:
                    import pythoncom

                    pythoncom.CoInitialize()
                except Exception:
                    pass

                import pyttsx3

                engine = pyttsx3.init()
                engine.setProperty("rate", 172)
                engine.save_to_file(text, tmp_path)
                engine.runAndWait()
                engine.stop()

                if os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 44:
                    with open(tmp_path, "rb") as f:
                        b64 = base64.b64encode(f.read()).decode("ascii")
                    if len(self._cache) < 64:
                        self._cache[text] = b64
                    return b64
            except Exception:
                return None
            finally:
                try:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
                except OSError:
                    pass
                try:
                    import pythoncom

                    pythoncom.CoUninitialize()
                except Exception:
                    pass
            return None


_SYNTH = OfflineTtsSynthesizer()


class VoiceCoach:
    """
    Asynchronous priority speech queue with per-category and per-phrase cooldowns.
    Prevents duplicate spam, overlapping playback, and webcam loop blocking.
    """

    def __init__(
        self,
        exercise_name: ExerciseName,
        workout_mode: WorkoutMode,
        target_value: Optional[int],
        emit_callback: Callable[[Dict[str, object]], Awaitable[None]],
    ) -> None:
        self.exercise_name = exercise_name
        self.workout_mode = workout_mode
        self.target_value = target_value
        self._emit = emit_callback

        self._queue: asyncio.PriorityQueue[QueuedCue] = asyncio.PriorityQueue(maxsize=12)
        self._seq = 0
        self._running = False
        self._worker_task: Optional[asyncio.Task] = None

        self._last_sent_by_text: Dict[str, float] = {}
        self._last_sent_by_category: Dict[str, float] = {}
        self._halfway_sent = False
        self._last_five_sent = False
        self._completion_sent = False
        self._last_announced_rep = 0
        self._motivation_idx = 0

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._worker_task = asyncio.create_task(self._run_worker())

        self.enqueue(
            Priority.CRITICAL,
            "welcome",
            "Welcome to your workout.",
            cooldown_category_sec=0.0,
        )
        self.enqueue(
            Priority.CRITICAL,
            "instruction",
            _EXERCISE_INSTRUCTIONS.get(self.exercise_name, "Get ready to begin."),
            cooldown_category_sec=0.0,
        )
        self.enqueue(
            Priority.CRITICAL,
            "countdown",
            "Starting in 3, 2, 1, go!",
            cooldown_category_sec=0.0,
        )

    async def stop(self) -> None:
        self._running = False
        if self._worker_task is not None:
            self._seq += 1
            try:
                self._queue.put_nowait(
                    QueuedCue(priority=99, seq=self._seq, category="_stop", text="")
                )
            except asyncio.QueueFull:
                pass
            await self._worker_task
            self._worker_task = None

    def enqueue(
        self,
        priority: int,
        category: str,
        text: str,
        cooldown_text_sec: float = 6.0,
        cooldown_category_sec: float = 4.0,
    ) -> bool:
        if not self._running or not text:
            return False

        now = time.monotonic()
        last_text_at = self._last_sent_by_text.get(text, 0.0)
        if cooldown_text_sec > 0 and (now - last_text_at) < cooldown_text_sec:
            return False

        last_cat_at = self._last_sent_by_category.get(category, 0.0)
        if cooldown_category_sec > 0 and (now - last_cat_at) < cooldown_category_sec:
            return False

        if self._queue.full():
            return False

        self._last_sent_by_text[text] = now
        self._last_sent_by_category[category] = now
        self._seq += 1
        self._queue.put_nowait(
            QueuedCue(priority=priority, seq=self._seq, category=category, text=text)
        )
        return True

    def on_progress(
        self,
        current_count: int,
        posture_ok: bool,
        posture_feedback: str,
        pace_cue: Optional[str] = None,
    ) -> None:
        if not posture_ok and posture_feedback and "Waiting" not in posture_feedback:
            self.enqueue(
                Priority.MEDIUM,
                "posture",
                posture_feedback,
                cooldown_text_sec=7.0,
                cooldown_category_sec=6.0,
            )

        if self.workout_mode == "trainer" and self.target_value and self.target_value > 0:
            halfway_mark = self.target_value // 2
            if not self._halfway_sent and halfway_mark >= 2 and current_count >= halfway_mark:
                if self.enqueue(
                    Priority.HIGH,
                    "milestone_halfway",
                    "You are halfway there! Keep going!",
                    cooldown_category_sec=1.5,
                ):
                    self._halfway_sent = True

            remaining = self.target_value - current_count
            if not self._last_five_sent and self.target_value > 5 and 0 < remaining <= 5:
                unit = "seconds" if self.exercise_name == "plank" else "repetitions"
                if self.enqueue(
                    Priority.HIGH,
                    "milestone_last_five",
                    f"Only five {unit} remaining!",
                    cooldown_category_sec=1.5,
                ):
                    self._last_five_sent = True

        if (
            self.exercise_name != "plank"
            and current_count > self._last_announced_rep
        ):
            self._last_announced_rep = current_count
            if current_count % 5 == 0:
                msg = _MOTIVATION_MESSAGES[self._motivation_idx % len(_MOTIVATION_MESSAGES)]
                self._motivation_idx += 1
                self.enqueue(
                    Priority.LOW,
                    "motivation",
                    f"{current_count}! {msg}",
                    cooldown_text_sec=4.0,
                    cooldown_category_sec=3.0,
                )
            elif self.workout_mode == "trainer":
                self.enqueue(
                    Priority.LOW,
                    "rep_count",
                    str(current_count),
                    cooldown_text_sec=1.0,
                    cooldown_category_sec=0.8,
                )

        if pace_cue:
            self.enqueue(
                Priority.LOW,
                "pace",
                pace_cue,
                cooldown_text_sec=8.0,
                cooldown_category_sec=6.0,
            )

    async def notify_completion(self) -> None:
        if self._completion_sent:
            return
        self._completion_sent = True
        msg = "Workout completed. Excellent work!"
        audio_b64 = await asyncio.to_thread(_SYNTH.synthesize_base64, msg)
        await self._emit(
            {
                "type": "voice_cue",
                "id": uuid.uuid4().hex[:12],
                "category": "completion",
                "priority": Priority.CRITICAL,
                "text": msg,
                "audio_base64": audio_b64,
            }
        )

    async def _run_worker(self) -> None:
        while self._running:
            cue = await self._queue.get()
            if cue.category == "_stop" or not self._running:
                break
            # Drop stale low-priority cues older than 4 seconds
            if cue.priority >= Priority.LOW and (time.monotonic() - cue.created_at) > 4.0:
                continue

            audio_b64 = await asyncio.to_thread(_SYNTH.synthesize_base64, cue.text)
            if not self._running:
                break

            try:
                await self._emit(
                    {
                        "type": "voice_cue",
                        "id": uuid.uuid4().hex[:12],
                        "category": cue.category,
                        "priority": cue.priority,
                        "text": cue.text,
                        "audio_base64": audio_b64,
                    }
                )
            except Exception:
                break
            await asyncio.sleep(0.15)
