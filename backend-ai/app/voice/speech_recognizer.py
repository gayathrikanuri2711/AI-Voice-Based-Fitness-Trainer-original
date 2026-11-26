import json
import os
import threading
from pathlib import Path
from typing import Optional

from vosk import KaldiRecognizer, Model, SetLogLevel

from app.config import settings

SetLogLevel(-1)

_MODEL_LOCK = threading.Lock()
_VOSK_MODEL: Optional[Model] = None
_MODEL_LOAD_ATTEMPTED = False


def get_vosk_model() -> Optional[Model]:
    global _VOSK_MODEL, _MODEL_LOAD_ATTEMPTED
    with _MODEL_LOCK:
        if _MODEL_LOAD_ATTEMPTED:
            return _VOSK_MODEL
        _MODEL_LOAD_ATTEMPTED = True

        base_dir = Path(__file__).resolve().parents[2]
        model_path = Path(settings.vosk_model_path)
        if not model_path.is_absolute():
            model_path = base_dir / model_path

        if model_path.exists() and os.path.isdir(model_path):
            _VOSK_MODEL = Model(str(model_path))
        else:
            _VOSK_MODEL = None
        return _VOSK_MODEL


class SessionSpeechRecognizer:
    """Per-session offline Vosk recognizer for 16kHz mono PCM16 audio chunks."""

    def __init__(self, sample_rate: int = 16000) -> None:
        self.sample_rate = sample_rate
        model = get_vosk_model()
        self._recognizer: Optional[KaldiRecognizer] = (
            KaldiRecognizer(model, sample_rate) if model is not None else None
        )
        self._last_partial: str = ""

    @property
    def available(self) -> bool:
        return self._recognizer is not None

    def process_pcm_chunk(self, pcm_bytes: bytes) -> Optional[str]:
        if self._recognizer is None or not pcm_bytes:
            return None

        if self._recognizer.AcceptWaveform(pcm_bytes):
            res = json.loads(self._recognizer.Result())
            text = (res.get("text") or "").strip()
            self._last_partial = ""
            return text or None

        partial_res = json.loads(self._recognizer.PartialResult())
        partial = (partial_res.get("partial") or "").strip()
        if partial and partial != self._last_partial:
            self._last_partial = partial
            # Return partial number words quickly so UI stays responsive
            return partial
        return None
