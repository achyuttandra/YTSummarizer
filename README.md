# YT Summarizer — Chrome Extension

AI-powered YouTube video summarizer using **Claude** (Anthropic). Click a button, get a summary. Uses captions when available, falls back to audio transcription (Groq Whisper — free) when they're not.

## Architecture

```
┌──────────────────────────┐     ┌─────────────────────────┐
│   Chrome Extension       │     │   Backend Server         │
│                          │     │   (Node.js + Express)    │
│  content.js              │     │                          │
│  ├─ Injects "Summarize"  │────▶│  /api/summarize          │
│  │  button on YouTube    │     │  ├─ Transcript Service   │
│  └─ Shows side panel     │     │  │  (youtube-transcript) │
│                          │     │  ├─ Audio Fallback       │
│  background.js           │     │  │  (yt-dlp + Groq       │
│  └─ Proxies API calls    │     │  │   Whisper — FREE)     │
│                          │     │  └─ Summarizer           │
│  popup.html              │     │     (Claude Sonnet 4)    │
│  └─ Extension settings   │     │                          │
└──────────────────────────┘     └─────────────────────────┘
```

## Quick Start

### 1. Get your API keys

- **Anthropic API key** (required): https://console.anthropic.com/settings/keys
  - Pro subscribers get $5/month in free API credits
- **Groq API key** (optional, free): https://console.groq.com/keys
  - Only needed for videos without captions

### 2. Set up the backend

```bash
cd backend
cp .env.example .env
# Edit .env and add your API keys

npm install
npm start
```

The server runs on `http://localhost:3456`.

### 3. Install yt-dlp (for audio fallback)

Only needed for videos that don't have captions.

```bash
# macOS
brew install yt-dlp

# Windows
winget install yt-dlp

# Linux / pip
pip install yt-dlp
```

### 4. Load the Chrome extension

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select the `extension/` folder from this project
5. Navigate to any YouTube video — you'll see a purple **Summarize Video** button

## How It Works

1. **Content script** injects a "Summarize" button into YouTube's UI
2. On click, the **background worker** sends the video ID to your local backend
3. Backend tries to extract **captions** first (free, fast)
4. If no captions → downloads audio via **yt-dlp** and transcribes with **Groq Whisper** (free)
5. Transcript is sent to **Claude Sonnet** for summarization
6. Summary appears in a slide-out **side panel** on the YouTube page

## Cost Estimate

| Component       | Cost                           |
|-----------------|--------------------------------|
| Captions        | Free (YouTube's built-in data) |
| Audio (Groq)    | Free (Groq's free tier)        |
| Claude summary  | ~$0.001-0.005 per video        |
| **Total**       | **Nearly free**                |

## Project Structure

```
yt-summarizer-extension/
├── extension/
│   ├── manifest.json        # Chrome extension config
│   ├── content.js           # YouTube page integration
│   ├── background.js        # Service worker (API proxy)
│   ├── popup.html           # Extension popup UI
│   ├── popup.js             # Popup logic
│   ├── icons/               # Extension icons
│   └── styles/
│       └── content.css      # Injected YouTube styles
├── backend/
│   ├── server.js            # Express server
│   ├── services/
│   │   ├── transcript.js    # YouTube captions extraction
│   │   ├── audio.js         # yt-dlp + Groq Whisper fallback
│   │   └── summarizer.js    # Claude API summarization
│   ├── package.json
│   ├── .env.example
│   └── .gitignore
└── README.md
```

## Configuration

Edit settings via the extension popup (click the extension icon) or modify directly:

- **Backend URL**: Where the backend server is running (default: `http://localhost:3456`)
- **Default format**: Paragraph or bullet points

## Why Claude?

- **200K token context window** — can handle transcripts of 5+ hour videos
- **Superior summarization** — Claude excels at preserving nuance and structure
- **Pro subscriber credits** — $5/month free API usage included with Claude Pro

## Customization Ideas

- Swap Claude Sonnet for Claude Haiku for faster/cheaper summaries
- Add timestamp-linked summaries (the transcript data includes timestamps)
- Support multiple languages
- Add "Ask a question about this video" feature
- Store summary history locally
- Deploy the backend to a cloud service for use without running locally

## License

MIT
