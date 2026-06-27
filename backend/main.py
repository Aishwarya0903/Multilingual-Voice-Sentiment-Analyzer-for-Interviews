import uuid
import time
import asyncio
import json
import os
from datetime import datetime
from typing import Dict, List
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from models import AnalysisEvent, SessionReport
from analyzer import analyze
from transcriber import transcribe_chunk
from audio_stream import AudioStreamCapture

load_dotenv()

app = FastAPI(
    title="Multilingual Voice Sentiment Analyzer API",
    description="Real-time audio transcription and sentiment analysis for interviews",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Active sessions store
sessions: Dict[str, dict] = {}
# WebSocket connections per session
ws_connections: Dict[str, List[WebSocket]] = {}


@app.get("/")
def root():
    return {"status": "ok", "message": "Multilingual Voice Sentiment Analyzer API running"}


@app.post("/session/start")
def start_session(candidate_name: str = "Candidate", language_hint: str = "auto"):
    session_id = str(uuid.uuid4())
    sessions[session_id] = {
        "candidate_name": candidate_name,
        "language_hint": language_hint,
        "started_at": time.time(),
        "events": [],
        "capture": None,
    }
    ws_connections[session_id] = []
    return {"session_id": session_id, "message": "Session started. Connect via WebSocket to begin streaming."}


@app.post("/session/{session_id}/stop")
def stop_session(session_id: str):
    session = sessions.get(session_id)
    if not session:
        return {"error": "Session not found"}
    capture: AudioStreamCapture = session.get("capture")
    if capture:
        capture.stop()
    return {"session_id": session_id, "report_url": f"/session/{session_id}/report"}


@app.get("/session/{session_id}/report")
def get_report(session_id: str):
    session = sessions.get(session_id)
    if not session:
        return {"error": "Session not found"}

    events: List[AnalysisEvent] = session["events"]
    if not events:
        return {"error": "No data recorded yet"}

    avg_confidence = round(sum(e.confidence_score for e in events) / len(events), 1)
    avg_hesitation = round(sum(e.hesitation_score for e in events) / len(events), 1)

    from collections import Counter
    sentiment_counts = Counter(e.sentiment for e in events)
    emotion_counts = Counter(e.emotion for e in events)
    dominant_sentiment = sentiment_counts.most_common(1)[0][0]
    dominant_emotion = emotion_counts.most_common(1)[0][0]

    detected_language = events[-1].language if events else "en"
    full_transcript = " ".join(e.transcript for e in events if e.transcript != "[silence]")

    heatmap_data = [
        {"time": e.timestamp, "score": e.confidence_score, "label": e.emotion}
        for e in events
    ]

    duration = time.time() - session["started_at"]

    return SessionReport(
        session_id=session_id,
        duration_seconds=round(duration, 1),
        language_detected=detected_language,
        events=events,
        avg_confidence=avg_confidence,
        avg_hesitation=avg_hesitation,
        dominant_sentiment=dominant_sentiment,
        dominant_emotion=dominant_emotion,
        full_transcript=full_transcript,
        heatmap_data=heatmap_data,
    )


@app.websocket("/ws/stream/{session_id}")
async def websocket_stream(websocket: WebSocket, session_id: str):
    """
    WebSocket endpoint. Once connected:
    1. Starts audio capture for the session
    2. Transcribes each 3-second chunk
    3. Analyzes and pushes AnalysisEvent as JSON to the client
    """
    await websocket.accept()
    session = sessions.get(session_id)
    if not session:
        await websocket.send_text(json.dumps({"error": "Session not found"}))
        await websocket.close()
        return

    ws_connections.setdefault(session_id, []).append(websocket)

    capture = AudioStreamCapture()
    session["capture"] = capture
    capture.start()
    session_start = time.time()

    try:
        while True:
            # Non-blocking chunk retrieval with asyncio
            loop = asyncio.get_event_loop()
            try:
                audio_chunk = await loop.run_in_executor(None, capture.get_chunk, 6)
            except Exception:
                break

            timestamp = time.time() - session_start

            # Transcribe
            try:
                text, language = await loop.run_in_executor(
                    None, transcribe_chunk, audio_chunk
                )
            except Exception as e:
                text, language = f"[transcription error: {e}]", "en"

            # Analyze
            event = analyze(text, timestamp, language)
            session["events"].append(event)

            # Push to WebSocket
            await websocket.send_text(event.model_dump_json())

    except WebSocketDisconnect:
        pass
    finally:
        capture.stop()
        if websocket in ws_connections.get(session_id, []):
            ws_connections[session_id].remove(websocket)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
