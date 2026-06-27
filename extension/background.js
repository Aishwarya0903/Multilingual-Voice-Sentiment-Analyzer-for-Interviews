// Background service worker for VoiceLens extension
// Handles session state and tab communication

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ vlActive: false, vlSessionId: null });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'GET_STATE') {
    chrome.storage.local.get(['vlActive', 'vlSessionId'], sendResponse);
    return true; // async
  }

  if (msg.type === 'SET_SESSION') {
    chrome.storage.local.set({ vlActive: true, vlSessionId: msg.sessionId });
    // Forward to content script in active tab
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: 'START_SESSION',
          sessionId: msg.sessionId,
        });
      }
    });
  }

  if (msg.type === 'CLEAR_SESSION') {
    chrome.storage.local.set({ vlActive: false, vlSessionId: null });
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'STOP_SESSION' });
      }
    });
  }
});
