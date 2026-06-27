from pydantic import BaseModel
from typing import List, Optional


class AnalysisEvent(BaseModel):
    timestamp: float          # seconds from session start
    transcript: str
    language: str
    sentiment: str            # positive | neutral | negative
    confidence_score: float   # 0-100
    hesitation_score: float   # 0-100 (higher = more hesitant)
    filler_count: int
    emotion: str              # calm | nervous | excited | uncertain


class SessionReport(BaseModel):
    session_id: str
    duration_seconds: float
    language_detected: str
    events: List[AnalysisEvent]
    avg_confidence: float
    avg_hesitation: float
    dominant_sentiment: str
    dominant_emotion: str
    full_transcript: str
    heatmap_data: List[dict]   # [{time, score, label}]


class SessionStartResponse(BaseModel):
    session_id: str
    message: str


class SessionStopResponse(BaseModel):
    session_id: str
    report_url: str
