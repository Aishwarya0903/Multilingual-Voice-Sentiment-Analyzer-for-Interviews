/**
 * VoiceLens Content Script
 * Injects a floating overlay panel on Zoom and Google Meet pages.
 * Connects to the local WebSocket server and displays live analysis.
 */

const WS_URL = 'ws://localhost:8001/ws/stream/';
const PANEL_ID = 'voicelens-overlay';

let ws = null;
let sessionId = null;
let panel = null;

// ─── Create Overlay Panel ───────────────────────────────────────────────────

function createPanel() {
  if (document.getElementById(PANEL_ID)) return;

  panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.innerHTML = `
    <div id="vl-header">
      <span>🎙 VoiceLens</span>
      <button id="vl-close">✕</button>
    </div>
    <div id="vl-body">
      <div class="vl-row">
        <span class="vl-label">Confidence</span>
        <span class="vl-value" id="vl-confidence">—</span>
      </div>
      <div class="vl-progress-bar"><div id="vl-conf-bar" class="vl-bar"></div></div>
      <div class="vl-row">
        <span class="vl-label">Emotion</span>
        <span class="vl-value" id="vl-emotion">—</span>
      </div>
      <div class="vl-row">
        <span class="vl-label">Sentiment</span>
        <span class="vl-value" id="vl-sentiment">—</span>
      </div>
      <div class="vl-row">
        <span class="vl-label">Hesitation</span>
        <span class="vl-value" id="vl-hesitation">—</span>
      </div>
      <div class="vl-row">
        <span class="vl-label">Fillers</span>
        <span class="vl-value" id="vl-fillers">—</span>
      </div>
      <div id="vl-transcript"></div>
      <div id="vl-status">Waiting for session…</div>
    </div>
  `;

  const style = document.createElement('style');
  style.textContent = `
    #voicelens-overlay {
      position: fixed;
      top: 20px;
      right: 20px;
      width: 230px;
      background: rgba(10, 15, 30, 0.95);
      border: 1px solid #1e293b;
      border-radius: 14px;
      z-index: 999999;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 13px;
      color: #e2e8f0;
      backdrop-filter: blur(12px);
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      cursor: move;
      user-select: none;
    }
    #vl-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      border-bottom: 1px solid #1e293b;
      font-weight: 700;
      color: #818cf8;
    }
    #vl-close {
      background: none; border: none; color: #64748b;
      cursor: pointer; font-size: 14px; padding: 0;
    }
    #vl-body { padding: 12px 14px; }
    .vl-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .vl-label { color: #64748b; }
    .vl-value { font-weight: 700; }
    .vl-progress-bar {
      background: #1e293b;
      border-radius: 4px;
      height: 5px;
      margin-bottom: 10px;
    }
    .vl-bar {
      height: 100%;
      border-radius: 4px;
      background: #6366f1;
      transition: width 0.5s ease;
    }
    #vl-transcript {
      font-size: 11px;
      color: #64748b;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid #1e293b;
      max-height: 60px;
      overflow: hidden;
      line-height: 1.5;
    }
    #vl-status {
      font-size: 11px;
      color: #334155;
      margin-top: 6px;
      text-align: center;
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(panel);

  // Close button
  document.getElementById('vl-close').addEventListener('click', () => {
    panel.remove();
    if (ws) ws.close();
  });

  // Drag to move
  makeDraggable(panel);
}

function makeDraggable(el) {
  let ox = 0, oy = 0;
  el.addEventListener('mousedown', (e) => {
    if (e.target.id === 'vl-close') return;
    ox = e.clientX - el.getBoundingClientRect().left;
    oy = e.clientY - el.getBoundingClientRect().top;
    const move = (ev) => {
      el.style.left = (ev.clientX - ox) + 'px';
      el.style.top = (ev.clientY - oy) + 'px';
      el.style.right = 'auto';
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', () => document.removeEventListener('mousemove', move), { once: true });
  });
}

// ─── Update Panel ────────────────────────────────────────────────────────────

const EMOTION_COLORS = { calm: '#22c55e', excited: '#6366f1', nervous: '#f59e0b', uncertain: '#ef4444' };
const SENTIMENT_COLORS = { positive: '#22c55e', neutral: '#94a3b8', negative: '#ef4444' };

function updatePanel(event) {
  const conf = Math.round(event.confidence_score);
  const emotionColor = EMOTION_COLORS[event.emotion] || '#94a3b8';
  const sentimentColor = SENTIMENT_COLORS[event.sentiment] || '#94a3b8';

  document.getElementById('vl-confidence').textContent = conf;
  document.getElementById('vl-confidence').style.color = emotionColor;
  document.getElementById('vl-conf-bar').style.width = conf + '%';
  document.getElementById('vl-conf-bar').style.background = emotionColor;
  document.getElementById('vl-emotion').textContent = event.emotion;
  document.getElementById('vl-emotion').style.color = emotionColor;
  document.getElementById('vl-sentiment').textContent = event.sentiment;
  document.getElementById('vl-sentiment').style.color = sentimentColor;
  document.getElementById('vl-hesitation').textContent = Math.round(event.hesitation_score);
  document.getElementById('vl-fillers').textContent = event.filler_count;
  document.getElementById('vl-transcript').textContent = event.transcript?.slice(0, 100) + (event.transcript?.length > 100 ? '…' : '');
  document.getElementById('vl-status').textContent = `${(event.timestamp).toFixed(1)}s · ${(event.language || 'en').toUpperCase()}`;
}

// ─── WebSocket Connect ────────────────────────────────────────────────────────

function connectWS(sid) {
  sessionId = sid;
  const url = WS_URL + sid;
  ws = new WebSocket(url);

  ws.onopen = () => {
    if (document.getElementById('vl-status')) {
      document.getElementById('vl-status').textContent = '● Connected';
    }
  };

  ws.onmessage = (e) => {
    try {
      const event = JSON.parse(e.data);
      if (!event.error) updatePanel(event);
    } catch (_) {}
  };

  ws.onerror = () => {
    if (document.getElementById('vl-status')) {
      document.getElementById('vl-status').textContent = '✕ Cannot reach server';
    }
  };

  ws.onclose = () => {
    if (document.getElementById('vl-status')) {
      document.getElementById('vl-status').textContent = 'Disconnected';
    }
  };
}

// ─── Listen for messages from popup ──────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'START_SESSION') {
    createPanel();
    connectWS(msg.sessionId);
  }
  if (msg.type === 'STOP_SESSION') {
    if (ws) ws.close();
    if (document.getElementById('vl-status')) {
      document.getElementById('vl-status').textContent = 'Session ended';
    }
  }
});

// Auto-inject panel if session is stored
chrome.storage.local.get(['vlSessionId', 'vlActive'], (res) => {
  if (res.vlActive && res.vlSessionId) {
    createPanel();
    connectWS(res.vlSessionId);
  }
});
