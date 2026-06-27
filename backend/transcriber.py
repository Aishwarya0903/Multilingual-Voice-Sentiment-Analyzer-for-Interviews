import whisper
import numpy as np
import os
import tempfile
import soundfile as sf
from typing import Tuple

_model = None


def get_model():
    global _model
    if _model is None:
        model_size = os.getenv("WHISPER_MODEL", "base")
        print(f"[Whisper] Loading model: {model_size}")
        _model = whisper.load_model(model_size)
    return _model


def transcribe_chunk(audio_data: np.ndarray, sample_rate: int = 16000) -> Tuple[str, str]:
    """
    Transcribe a numpy audio chunk.
    Returns: (transcript_text, detected_language)
    """
    model = get_model()

    # Write to a temp WAV file (Whisper expects file or float32 numpy array)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        sf.write(tmp.name, audio_data, sample_rate)
        tmp_path = tmp.name

    try:
        result = model.transcribe(tmp_path, task="transcribe", fp16=False)
        text = result.get("text", "").strip()
        language = result.get("language", "en")
        return text, language
    finally:
        os.unlink(tmp_path)


def transcribe_file(file_path: str) -> Tuple[str, str]:
    """Transcribe a full audio file. Returns (text, language)."""
    model = get_model()
    result = model.transcribe(file_path, task="transcribe", fp16=False)
    return result.get("text", "").strip(), result.get("language", "en")
