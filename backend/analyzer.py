import re
from typing import Tuple
from models import AnalysisEvent
import time

# Lazy-load HuggingFace pipeline to avoid slow startup
_sentiment_pipeline = None


def get_sentiment_pipeline():
    global _sentiment_pipeline
    if _sentiment_pipeline is None:
        from transformers import pipeline
        print("[HuggingFace] Loading sentiment model...")
        _sentiment_pipeline = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english",
            truncation=True,
            max_length=512,
        )
    return _sentiment_pipeline


FILLER_WORDS = [
    "um", "uh", "like", "you know", "basically", "literally",
    "kind of", "sort of", "i mean", "actually", "so", "right",
]

HESITATION_PHRASES = [
    "i'm not sure", "i think maybe", "i guess", "probably", "not really",
    "i don't know", "i'm not certain", "it might be", "perhaps",
]

CONFIDENT_PHRASES = [
    "i implemented", "i built", "i designed", "i led", "i created",
    "i solved", "i optimized", "i developed", "we achieved", "the result was",
]


def count_fillers(text: str) -> int:
    text_lower = text.lower()
    return sum(text_lower.count(f) for f in FILLER_WORDS)


def score_hesitation(text: str) -> float:
    """0 = very confident, 100 = very hesitant"""
    text_lower = text.lower()
    words = text_lower.split()
    if not words:
        return 50.0

    hesitation_hits = sum(1 for ph in HESITATION_PHRASES if ph in text_lower)
    confidence_hits = sum(1 for ph in CONFIDENT_PHRASES if ph in text_lower)
    filler_count = count_fillers(text)
    filler_density = filler_count / max(1, len(words))

    score = 30.0
    score += hesitation_hits * 15
    score -= confidence_hits * 10
    score += filler_density * 100
    return max(0, min(100, score))


def score_confidence(text: str, sentiment_label: str) -> float:
    """0 = not confident, 100 = very confident"""
    hesitation = score_hesitation(text)
    base = 100 - hesitation
    if sentiment_label == "POSITIVE":
        base += 10
    elif sentiment_label == "NEGATIVE":
        base -= 10
    return max(0, min(100, round(base, 1)))


def classify_emotion(confidence: float, hesitation: float, sentiment: str) -> str:
    if confidence >= 75 and hesitation < 30:
        return "calm"
    if confidence >= 60 and sentiment == "POSITIVE":
        return "excited"
    if hesitation >= 60:
        return "nervous"
    return "uncertain"


def analyze(text: str, timestamp: float, language: str) -> AnalysisEvent:
    """Full analysis pipeline for a transcribed chunk."""
    if not text.strip():
        return AnalysisEvent(
            timestamp=timestamp,
            transcript="[silence]",
            language=language,
            sentiment="neutral",
            confidence_score=50.0,
            hesitation_score=50.0,
            filler_count=0,
            emotion="calm",
        )

    # Sentiment
    try:
        pipeline = get_sentiment_pipeline()
        result = pipeline(text[:512])[0]
        sentiment_label = result["label"]   # POSITIVE | NEGATIVE
        sentiment_str = sentiment_label.lower() if sentiment_label != "NEGATIVE" else "negative"
        if sentiment_label == "POSITIVE":
            sentiment_str = "positive"
        else:
            sentiment_str = "negative"
    except Exception:
        sentiment_label = "POSITIVE"
        sentiment_str = "neutral"

    hesitation = score_hesitation(text)
    confidence = score_confidence(text, sentiment_label)
    fillers = count_fillers(text)
    emotion = classify_emotion(confidence, hesitation, sentiment_label)

    return AnalysisEvent(
        timestamp=round(timestamp, 2),
        transcript=text,
        language=language,
        sentiment=sentiment_str,
        confidence_score=round(confidence, 1),
        hesitation_score=round(hesitation, 1),
        filler_count=fillers,
        emotion=emotion,
    )
