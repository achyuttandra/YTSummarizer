/**
 * YT Summarizer - Content Script
 * Injected into YouTube watch pages. Adds a "Summarize" button
 * and a slide-out panel to display AI-generated summaries.
 */

(() => {
  // Prevent double-injection
  if (document.getElementById('yt-summarizer-btn')) return;

  const BACKEND_URL = 'http://localhost:3456';

  // ── Helpers ──────────────────────────────────────────────

  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('v');
  }

  function getVideoTitle() {
    const el =
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('h1.title');
    return el ? el.textContent.trim() : '';
  }

  // ── Create UI Elements ───────────────────────────────────

  function createSummarizeButton() {
    const btn = document.createElement('button');
    btn.id = 'yt-summarizer-btn';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>
      Summarize Video
    `;
    btn.addEventListener('click', handleSummarize);
    return btn;
  }

  function createPanel() {
    const panel = document.createElement('div');
    panel.id = 'yt-summarizer-panel';
    panel.innerHTML = `
      <div class="yts-panel-header">
        <h2>YT Summarizer</h2>
        <button class="yts-close-btn" id="yts-close">&times;</button>
      </div>
      <div class="yts-panel-content" id="yts-content">
        <p style="color:#888; text-align:center; margin-top:40px;">
          Click "Summarize Video" to get started.
        </p>
      </div>
      <div class="yts-panel-footer">
        <button class="yts-footer-btn" id="yts-copy">Copy Summary</button>
        <button class="yts-footer-btn" id="yts-format-toggle">Bullet Points</button>
      </div>
    `;
    document.body.appendChild(panel);

    document.getElementById('yts-close').addEventListener('click', () => {
      panel.classList.remove('open');
    });

    document.getElementById('yts-copy').addEventListener('click', () => {
      const content = document.getElementById('yts-content');
      navigator.clipboard.writeText(content.innerText).then(() => {
        const btn = document.getElementById('yts-copy');
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = 'Copy Summary'), 2000);
      });
    });

    document.getElementById('yts-format-toggle').addEventListener('click', () => {
      // Send message to background to re-format
      const videoId = getVideoId();
      if (videoId && lastSummaryText) {
        const btn = document.getElementById('yts-format-toggle');
        const isBullet = btn.textContent === 'Bullet Points';
        btn.textContent = isBullet ? 'Paragraph' : 'Bullet Points';
        requestSummary(videoId, isBullet ? 'bullets' : 'paragraph');
      }
    });

    return panel;
  }

  // ── Summary Logic ────────────────────────────────────────

  let lastSummaryText = '';

  async function handleSummarize() {
    const videoId = getVideoId();
    if (!videoId) return;

    const panel = document.getElementById('yt-summarizer-panel') || createPanel();
    panel.classList.add('open');

    const btn = document.getElementById('yt-summarizer-btn');
    btn.classList.add('loading');
    btn.innerHTML = `<span class="yts-spinner"></span> Summarizing...`;

    await requestSummary(videoId, 'paragraph');

    btn.classList.remove('loading');
    btn.innerHTML = `
      <svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>
      Summarize Video
    `;
  }

  async function requestSummary(videoId, format = 'paragraph') {
    const content = document.getElementById('yts-content');
    const title = getVideoTitle();

    content.innerHTML = `
      <div class="yts-loading">
        <div class="yts-spinner"></div>
        <p>Analyzing video content...</p>
      </div>
    `;

    try {
      // Send request to background service worker
      const response = await chrome.runtime.sendMessage({
        type: 'SUMMARIZE',
        videoId,
        title,
        format,
        backendUrl: BACKEND_URL,
      });

      if (response.error) {
        content.innerHTML = `
          <div class="yts-error">
            <p><strong>Error:</strong> ${escapeHtml(response.error)}</p>
            <p style="font-size:12px; margin-top:8px; color:#888;">
              Make sure the backend server is running on port 3456.
            </p>
          </div>
        `;
        return;
      }

      lastSummaryText = response.summary;
      const sourceBadge = response.source === 'audio'
        ? '<span class="yts-source-badge audio">Audio Transcription</span>'
        : '<span class="yts-source-badge transcript">Captions</span>';

      content.innerHTML = `
        ${sourceBadge}
        <div>${formatSummary(response.summary)}</div>
      `;
    } catch (err) {
      content.innerHTML = `
        <div class="yts-error">
          <p><strong>Connection Error</strong></p>
          <p style="font-size:12px; margin-top:8px; color:#888;">
            Could not connect to the backend. Is it running?<br>
            <code>cd backend && npm start</code>
          </p>
        </div>
      `;
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatSummary(text) {
    // Escape HTML first to prevent XSS, then apply markdown formatting
    const safe = escapeHtml(text);
    return safe
      .replace(/### (.+)/g, '<h3>$1</h3>')
      .replace(/## (.+)/g, '<h3>$1</h3>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^\- (.+)/gm, '<li>$1</li>')
      .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');
  }

  // ── Inject Button into YouTube UI ────────────────────────

  function injectButton() {
    // Avoid duplicates
    if (document.getElementById('yt-summarizer-btn')) return;

    // Try to find the actions bar below the video
    const targets = [
      '#top-level-buttons-computed',     // Desktop
      '#menu.ytd-watch-metadata',        // Newer layout
      '#actions.ytd-watch-metadata',     // Alt layout
      '#info #menu-container',           // Another variant
    ];

    let container = null;
    for (const selector of targets) {
      container = document.querySelector(selector);
      if (container) break;
    }

    if (container) {
      const btn = createSummarizeButton();
      container.prepend(btn);
      createPanel();
    }
  }

  // ── Observe YouTube SPA navigation ───────────────────────

  // YouTube is a SPA — we need to watch for page transitions
  let lastUrl = location.href;

  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      // Small delay for YouTube's UI to render
      setTimeout(injectButton, 1500);
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // Initial injection (with retry for slow page loads)
  function tryInject(retries = 10) {
    if (document.getElementById('yt-summarizer-btn')) return;
    injectButton();
    if (!document.getElementById('yt-summarizer-btn') && retries > 0) {
      setTimeout(() => tryInject(retries - 1), 1000);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => tryInject());
  } else {
    tryInject();
  }
})();
