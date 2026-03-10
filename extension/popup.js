/**
 * YT Summarizer - Popup Script
 * Manages extension settings.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Load saved settings
  chrome.storage.sync.get(['backendUrl', 'defaultFormat'], (data) => {
    if (data.backendUrl) {
      document.getElementById('backendUrl').value = data.backendUrl;
    }
    if (data.defaultFormat) {
      document.getElementById('defaultFormat').value = data.defaultFormat;
    }
  });

  // Save settings
  document.getElementById('saveBtn').addEventListener('click', () => {
    const backendUrl = document.getElementById('backendUrl').value.trim();
    const defaultFormat = document.getElementById('defaultFormat').value;

    chrome.storage.sync.set({ backendUrl, defaultFormat }, () => {
      const status = document.getElementById('status');
      status.classList.add('visible');
      setTimeout(() => status.classList.remove('visible'), 2000);
    });
  });
});
