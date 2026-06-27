const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const sessionInput = document.getElementById('session-input');
const statusEl = document.getElementById('status');
const activeInfo = document.getElementById('active-info');
const activeSid = document.getElementById('active-sid');

// Load current state
chrome.runtime.sendMessage({ type: 'GET_STATE' }, (res) => {
  if (res && res.vlActive && res.vlSessionId) {
    showActive(res.vlSessionId);
  }
});

startBtn.addEventListener('click', () => {
  const sid = sessionInput.value.trim();
  if (!sid) {
    statusEl.textContent = '⚠ Paste a session ID first';
    return;
  }
  chrome.runtime.sendMessage({ type: 'SET_SESSION', sessionId: sid });
  showActive(sid);
  statusEl.textContent = '✅ Overlay injected into active tab';
});

stopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_SESSION' });
  startBtn.style.display = 'block';
  stopBtn.style.display = 'none';
  activeInfo.style.display = 'none';
  sessionInput.value = '';
  statusEl.textContent = 'Session stopped';
});

function showActive(sid) {
  activeInfo.style.display = 'block';
  activeSid.textContent = sid;
  startBtn.style.display = 'none';
  stopBtn.style.display = 'block';
}
