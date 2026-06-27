import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler,
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

const API = 'http://localhost:8001'
const WS = 'ws://localhost:8001'

const EMOTION_COLOR = {
  calm: '#22c55e',
  excited: '#6366f1',
  nervous: '#f59e0b',
  uncertain: '#ef4444',
}

const SENTIMENT_COLOR = {
  positive: '#22c55e',
  neutral: '#94a3b8',
  negative: '#ef4444',
}

const s = {
  app: { minHeight: '100vh', background: '#0a0f1e' },
  nav: {
    background: '#0f172a',
    padding: '1rem 2rem',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottom: '1px solid #1e293b',
  },
  logo: { fontSize: '1.2rem', fontWeight: 800, color: '#818cf8' },
  container: { maxWidth: 1100, margin: '0 auto', padding: '2rem 1rem' },
  grid: { display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem', marginBottom: '1.5rem' },
  card: { background: '#0f172a', borderRadius: 16, padding: '1.5rem', border: '1px solid #1e293b' },
  h2: { fontSize: '1rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '1.25rem' },
  bigScore: { fontSize: '4rem', fontWeight: 900, lineHeight: 1, marginBottom: '0.25rem' },
  scoreLabel: { fontSize: '0.85rem', color: '#64748b' },
  btn: {
    padding: '0.75rem 1.5rem', borderRadius: 10, border: 'none',
    fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s',
  },
  transcriptBox: {
    background: '#1e293b', borderRadius: 10, padding: '1rem',
    maxHeight: 200, overflowY: 'auto', fontSize: '0.9rem', lineHeight: 1.7, color: '#cbd5e1',
    fontFamily: 'monospace',
  },
  eventRow: {
    display: 'flex', gap: '0.75rem', padding: '0.6rem 0',
    borderBottom: '1px solid #1e293b', alignItems: 'center', fontSize: '0.85rem',
  },
  badge: { padding: '0.2rem 0.7rem', borderRadius: 12, fontSize: '0.75rem', fontWeight: 700 },
  langPill: { padding: '0.3rem 0.8rem', borderRadius: 20, background: '#1e293b', color: '#94a3b8', fontSize: '0.8rem', fontWeight: 600 },
  statsRow: { display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' },
  statCard: { flex: 1, minWidth: 120, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1rem', textAlign: 'center' },
  statVal: { fontSize: '1.8rem', fontWeight: 800 },
  statLbl: { fontSize: '0.75rem', color: '#64748b', marginTop: 2 },
}

export default function App() {
  const [sessionId, setSessionId] = useState(null)
  const [events, setEvents] = useState([])
  const [isRecording, setIsRecording] = useState(false)
  const [candidateName, setCandidateName] = useState('')
  const [latestEvent, setLatestEvent] = useState(null)
  const wsRef = useRef(null)
  const transcriptRef = useRef(null)

  // Demo mode: simulate events when backend isn't running
  const demoIntervalRef = useRef(null)

  function startDemoMode(sid) {
    const DEMO_TEXTS = [
      { text: "I implemented a microservices architecture at my previous company using Docker and Kubernetes.", emotion: "calm", confidence: 85, hesitation: 12, sentiment: "positive", lang: "en" },
      { text: "Um, I think maybe we used, like, some kind of caching layer, Redis I believe.", emotion: "nervous", confidence: 42, hesitation: 68, sentiment: "neutral", lang: "en" },
      { text: "I led the migration of our monolith to event-driven architecture, reducing latency by 40%.", emotion: "excited", confidence: 91, hesitation: 8, sentiment: "positive", lang: "en" },
      { text: "I'm not really sure about the exact details of the algorithm we used.", emotion: "uncertain", confidence: 35, hesitation: 72, sentiment: "negative", lang: "en" },
      { text: "We solved the concurrency issue by implementing optimistic locking in the database layer.", emotion: "calm", confidence: 78, hesitation: 18, sentiment: "positive", lang: "en" },
    ]
    let i = 0
    demoIntervalRef.current = setInterval(() => {
      const d = DEMO_TEXTS[i % DEMO_TEXTS.length]
      const event = {
        timestamp: i * 3,
        transcript: d.text,
        language: d.lang,
        sentiment: d.sentiment,
        confidence_score: d.confidence,
        hesitation_score: d.hesitation,
        filler_count: Math.floor(Math.random() * 3),
        emotion: d.emotion,
      }
      setEvents(prev => [...prev, event])
      setLatestEvent(event)
      i++
    }, 3000)
  }

  async function startSession() {
    if (!candidateName.trim()) return alert('Enter candidate name')
    try {
      const { data } = await axios.post(`${API}/session/start?candidate_name=${encodeURIComponent(candidateName)}`)
      const sid = data.session_id
      setSessionId(sid)
      setEvents([])
      setIsRecording(true)

      // Connect WebSocket
      const ws = new WebSocket(`${WS}/ws/stream/${sid}`)
      wsRef.current = ws
      ws.onmessage = (e) => {
        const event = JSON.parse(e.data)
        if (event.error) return
        setEvents(prev => [...prev, event])
        setLatestEvent(event)
      }
      ws.onerror = () => {
        // Backend offline — start demo mode
        startDemoMode(sid)
      }
    } catch {
      // Backend offline — start demo mode
      const sid = 'demo-' + Date.now()
      setSessionId(sid)
      setEvents([])
      setIsRecording(true)
      startDemoMode(sid)
    }
  }

  async function stopSession() {
    setIsRecording(false)
    if (wsRef.current) wsRef.current.close()
    if (demoIntervalRef.current) clearInterval(demoIntervalRef.current)
    try {
      await axios.post(`${API}/session/${sessionId}/stop`)
    } catch { /* demo mode */ }
  }

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight
    }
  }, [events])

  const avgConfidence = events.length
    ? Math.round(events.reduce((a, e) => a + e.confidence_score, 0) / events.length)
    : 0

  const avgHesitation = events.length
    ? Math.round(events.reduce((a, e) => a + e.hesitation_score, 0) / events.length)
    : 0

  const totalFillers = events.reduce((a, e) => a + e.filler_count, 0)
  const detectedLang = latestEvent?.language?.toUpperCase() || '—'

  const chartData = {
    labels: events.map((_, i) => `${i * 3}s`),
    datasets: [
      {
        label: 'Confidence',
        data: events.map(e => e.confidence_score),
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99,102,241,0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 3,
      },
      {
        label: 'Hesitation',
        data: events.map(e => e.hesitation_score),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245,158,11,0.05)',
        fill: true,
        tension: 0.4,
        pointRadius: 3,
      },
    ],
  }

  const chartOptions = {
    responsive: true,
    animation: false,
    plugins: { legend: { labels: { color: '#94a3b8', boxWidth: 12 } } },
    scales: {
      x: { ticks: { color: '#475569', maxTicksLimit: 8 }, grid: { color: '#1e293b' } },
      y: { min: 0, max: 100, ticks: { color: '#475569' }, grid: { color: '#1e293b' } },
    },
  }

  return (
    <div style={s.app}>
      <nav style={s.nav}>
        <span style={s.logo}>🎙 VoiceLens — Multilingual Interview Analyzer</span>
        <span style={s.langPill}>Lang: {detectedLang}</span>
      </nav>

      <div style={s.container}>
        {/* Setup row */}
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', alignItems: 'center' }}>
          <input
            style={{
              flex: 1, padding: '0.75rem 1rem', borderRadius: 10, border: '1px solid #1e293b',
              background: '#0f172a', color: '#e2e8f0', fontSize: '1rem', outline: 'none',
            }}
            placeholder="Candidate name..."
            value={candidateName}
            onChange={e => setCandidateName(e.target.value)}
            disabled={isRecording}
          />
          {!isRecording ? (
            <button style={{ ...s.btn, background: '#6366f1', color: '#fff' }} onClick={startSession}>
              ▶ Start Session
            </button>
          ) : (
            <button style={{ ...s.btn, background: '#ef4444', color: '#fff' }} onClick={stopSession}>
              ⏹ Stop
            </button>
          )}
          {isRecording && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ef4444', fontWeight: 700, fontSize: '0.9rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', display: 'inline-block', animation: 'pulse 1s infinite' }} />
              LIVE
            </span>
          )}
        </div>

        {/* Stats row */}
        <div style={s.statsRow}>
          {[
            { val: avgConfidence, label: 'Avg Confidence', color: '#6366f1' },
            { val: avgHesitation, label: 'Avg Hesitation', color: '#f59e0b' },
            { val: totalFillers, label: 'Filler Words', color: '#94a3b8' },
            { val: events.length, label: 'Chunks Analyzed', color: '#22c55e' },
          ].map(({ val, label, color }) => (
            <div key={label} style={s.statCard}>
              <div style={{ ...s.statVal, color }}>{val}</div>
              <div style={s.statLbl}>{label}</div>
            </div>
          ))}
        </div>

        {/* Live score + emotion */}
        <div style={s.grid}>
          <div style={s.card}>
            <div style={s.h2}>Live Score</div>
            {latestEvent ? (
              <>
                <div style={{ ...s.bigScore, color: EMOTION_COLOR[latestEvent.emotion] }}>
                  {Math.round(latestEvent.confidence_score)}
                </div>
                <div style={s.scoreLabel}>Confidence Score</div>
                <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Emotion</span>
                    <span style={{ ...s.badge, background: `${EMOTION_COLOR[latestEvent.emotion]}22`, color: EMOTION_COLOR[latestEvent.emotion] }}>
                      {latestEvent.emotion}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Sentiment</span>
                    <span style={{ ...s.badge, background: '#1e293b', color: SENTIMENT_COLOR[latestEvent.sentiment] }}>
                      {latestEvent.sentiment}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Hesitation</span>
                    <span style={{ color: '#f59e0b', fontWeight: 700 }}>{Math.round(latestEvent.hesitation_score)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Fillers</span>
                    <span style={{ color: '#94a3b8', fontWeight: 700 }}>{latestEvent.filler_count}</span>
                  </div>
                </div>
              </>
            ) : (
              <div style={{ color: '#334155', fontSize: '0.9rem', marginTop: '1rem' }}>
                Start a session to see live scores
              </div>
            )}
          </div>

          {/* Confidence timeline chart */}
          <div style={s.card}>
            <div style={s.h2}>Confidence & Hesitation Timeline</div>
            {events.length > 0 ? (
              <Line data={chartData} options={chartOptions} />
            ) : (
              <div style={{ color: '#334155', fontSize: '0.9rem', paddingTop: '2rem', textAlign: 'center' }}>
                Chart will appear once recording starts
              </div>
            )}
          </div>
        </div>

        {/* Transcript & Event Feed */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div style={s.card}>
            <div style={s.h2}>Live Transcript</div>
            <div style={s.transcriptBox} ref={transcriptRef}>
              {events.map((e, i) => (
                <div key={i}>
                  <span style={{ color: '#334155' }}>[{e.timestamp.toFixed(1)}s] </span>
                  {e.transcript}
                </div>
              ))}
              {events.length === 0 && <span style={{ color: '#334155' }}>Transcript will appear here...</span>}
            </div>
          </div>

          <div style={s.card}>
            <div style={s.h2}>Event Feed</div>
            <div style={{ maxHeight: 220, overflowY: 'auto' }}>
              {[...events].reverse().slice(0, 10).map((e, i) => (
                <div key={i} style={s.eventRow}>
                  <span style={{ color: '#475569', minWidth: 48, fontSize: '0.8rem' }}>{e.timestamp.toFixed(1)}s</span>
                  <span style={{ ...s.badge, background: `${EMOTION_COLOR[e.emotion]}22`, color: EMOTION_COLOR[e.emotion] }}>
                    {e.emotion}
                  </span>
                  <span style={{ color: '#64748b', flex: 1, fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {e.transcript.slice(0, 60)}
                  </span>
                  <span style={{ fontWeight: 700, color: EMOTION_COLOR[e.emotion], minWidth: 36, textAlign: 'right' }}>
                    {Math.round(e.confidence_score)}
                  </span>
                </div>
              ))}
              {events.length === 0 && <div style={{ color: '#334155', fontSize: '0.9rem' }}>Events will appear here...</div>}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1 } 50% { opacity: 0.3 } }
      `}</style>
    </div>
  )
}
