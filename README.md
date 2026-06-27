# Multilingual Voice Sentiment Analyzer for Interviews

A real-time audio pipeline that transcribes candidate speech using OpenAI Whisper, analyzes sentiment, confidence, and hesitation across 10+ languages, and displays live insights on a React dashboard — plus a Chrome extension that overlays analytics on Zoom and Google Meet.

## Features

- **Real-time Transcription**: OpenAI Whisper for speech-to-text in 10+ languages
- **Sentiment & Confidence Analysis**: HuggingFace transformer models detect hesitation, nervousness, positive/negative affect
- **Live React Dashboard**: Confidence score timeline, emotional heatmaps, timestamped insights
- **Chrome Extension**: Overlays candidate analytics directly on Zoom/Google Meet
- **WebSocket Streaming**: Live updates pushed from backend to dashboard

## Tech Stack

| Layer | Tech |
|---|---|
| Backend | Python, FastAPI, WebSockets |
| Transcription | OpenAI Whisper |
| NLP/Sentiment | HuggingFace Transformers |
| Audio | PyAudio, librosa |
| Frontend | React, Chart.js |
| Extension | Vanilla JS (Chrome MV3) |

## Project Structure

```
multilingual-voice-analyzer/
├── backend/
│   ├── main.py              # FastAPI + WebSocket server
│   ├── transcriber.py       # Whisper transcription pipeline
│   ├── analyzer.py          # Sentiment & confidence analysis
│   ├── audio_stream.py      # Audio capture & chunking
│   ├── models.py            # Pydantic data models
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── Dashboard.jsx
│   │   └── HeatmapChart.jsx
│   ├── package.json
│   └── index.html
├── extension/
│   ├── manifest.json        # Chrome MV3 manifest
│   ├── content.js           # Injects overlay on Zoom/Meet
│   ├── background.js        # Service worker
│   ├── popup.html           # Extension popup UI
│   └── popup.js
└── README.md
```

## Setup

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
python -m spacy download en_core_web_sm

# Download Whisper model (first run auto-downloads)
python main.py
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

### 3. Chrome Extension

1. Open Chrome → `chrome://extensions/`
2. Enable **Developer Mode** (top right)
3. Click **Load unpacked** → select the `extension/` folder
4. Open Google Meet or Zoom and start a call

## Environment Variables

```
OPENAI_API_KEY=your_openai_key_here      # Optional: for Whisper API (else uses local)
HF_TOKEN=your_huggingface_token          # Optional: for gated models
WHISPER_MODEL=base                       # tiny | base | small | medium | large
```

## Supported Languages

English, Spanish, French, German, Hindi, Tamil, Telugu, Portuguese, Italian, Japanese, Korean, Arabic (auto-detected by Whisper)

## How It Works

1. Backend captures microphone audio in 3-second chunks
2. Each chunk → Whisper transcription → language auto-detected
3. Transcribed text → HuggingFace sentiment model → confidence + emotion score
4. Scores streamed via WebSocket to React dashboard in real-time
5. Chrome extension connects to same WebSocket → overlays scores on video call UI

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| WS | `/ws/stream` | WebSocket: receive live analysis events |
| POST | `/session/start` | Start audio capture session |
| POST | `/session/stop` | Stop capture, return full report |
| GET | `/session/{id}/report` | Get full session transcript + heatmap data |

## License

MIT
