import threading
import queue
import numpy as np
import time

SAMPLE_RATE = 16000
CHUNK_DURATION = 3   # seconds per analysis chunk
CHUNK_SAMPLES = SAMPLE_RATE * CHUNK_DURATION


class AudioStreamCapture:
    """
    Captures microphone audio in real-time and puts chunks into a queue.
    Falls back to simulated audio if PyAudio is unavailable (e.g. CI/CD).
    """

    def __init__(self):
        self.q: queue.Queue = queue.Queue()
        self._running = False
        self._thread = None
        self._use_pyaudio = False

        try:
            import pyaudio
            self._pa = pyaudio.PyAudio()
            self._use_pyaudio = True
        except Exception:
            print("[Audio] PyAudio not available — using simulated audio stream")

    def start(self):
        self._running = True
        if self._use_pyaudio:
            self._thread = threading.Thread(target=self._capture_loop, daemon=True)
        else:
            self._thread = threading.Thread(target=self._simulate_loop, daemon=True)
        self._thread.start()

    def stop(self):
        self._running = False
        if self._thread:
            self._thread.join(timeout=2)

    def get_chunk(self, timeout=5) -> np.ndarray:
        """Block until next audio chunk is available."""
        return self.q.get(timeout=timeout)

    def _capture_loop(self):
        import pyaudio
        stream = self._pa.open(
            format=pyaudio.paFloat32,
            channels=1,
            rate=SAMPLE_RATE,
            input=True,
            frames_per_buffer=1024,
        )
        buffer = []
        try:
            while self._running:
                data = stream.read(1024, exception_on_overflow=False)
                chunk = np.frombuffer(data, dtype=np.float32)
                buffer.extend(chunk.tolist())
                if len(buffer) >= CHUNK_SAMPLES:
                    self.q.put(np.array(buffer[:CHUNK_SAMPLES], dtype=np.float32))
                    buffer = buffer[CHUNK_SAMPLES:]
        finally:
            stream.stop_stream()
            stream.close()

    def _simulate_loop(self):
        """Generate silence + random noise for testing without a microphone."""
        while self._running:
            # Simulate ~3 seconds of audio
            noise = np.random.randn(CHUNK_SAMPLES).astype(np.float32) * 0.01
            self.q.put(noise)
            time.sleep(CHUNK_DURATION)
