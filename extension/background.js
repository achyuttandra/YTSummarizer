/**
 * YT Summarizer - Background Service Worker
 * Handles communication between content script and backend server.
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SUMMARIZE') {
    handleSummarize(message)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }));
    return true; // keep channel open for async response
  }
});

async function handleSummarize({ videoId, title, format, backendUrl }) {
  try {
    const response = await fetch(`${backendUrl}/api/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, title, format }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server error: ${response.status}`);
    }

    const data = await response.json();
    return {
      summary: data.summary,
      source: data.source, // 'transcript' or 'audio'
    };
  } catch (err) {
    return { error: err.message };
  }
}
