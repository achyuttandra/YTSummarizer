/**
 * YT Summarizer - Backend Server
 *
 * Handles:
 * 1. Transcript extraction from YouTube (captions)
 * 2. Audio fallback via yt-dlp + Groq Whisper (FREE)
 * 3. Summarization via Anthropic Claude API
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { getTranscript } = require('./services/transcript');
const { getAudioTranscript } = require('./services/audio');
const { summarize } = require('./services/summarizer');

const app = express();
const PORT = process.env.PORT || 3456;

// Only allow requests from the Chrome extension
app.use(cors({
  origin: [
    'chrome-extension://*',
    'http://localhost:3456',
  ],
}));
app.use(express.json());

// ── Rate limiting (simple in-memory) ───────────────────────
const rateLimit = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 10;       // 10 requests per minute

app.use('/api/summarize', (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW;

  if (!rateLimit.has(ip)) rateLimit.set(ip, []);
  const timestamps = rateLimit.get(ip).filter(t => t > windowStart);
  rateLimit.set(ip, timestamps);

  if (timestamps.length >= RATE_LIMIT_MAX) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  }

  timestamps.push(now);
  next();
});

// ── Health check ───────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.2.0', engine: 'groq-llama' });
});

// ── Main summarize endpoint ────────────────────────────────
app.post('/api/summarize', async (req, res) => {
  const { videoId, title, format = 'paragraph' } = req.body;

  if (!videoId) {
    return res.status(400).json({ error: 'videoId is required' });
  }

  // Validate videoId format to prevent injection attacks
  if (!/^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) {
    return res.status(400).json({ error: 'Invalid videoId format' });
  }

  console.log(`\n📹 Summarizing video: ${videoId} (${title || 'untitled'})`);

  try {
    let transcriptText = '';
    let source = 'transcript';

    // Step 1: Try to get captions/transcript
    try {
      console.log('  → Attempting transcript extraction...');
      transcriptText = await getTranscript(videoId);
      console.log(`  ✓ Got transcript (${transcriptText.length} chars)`);
    } catch (transcriptErr) {
      console.log(`  ✗ Transcript failed: ${transcriptErr.message}`);

      // Step 2: Fall back to audio transcription
      if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.startsWith('gsk_your')) {
        return res.status(422).json({
          error: 'No captions available and GROQ_API_KEY is not set for audio fallback. Add a free Groq key to .env.',
        });
      }

      console.log('  → Falling back to audio transcription (Groq Whisper)...');
      try {
        transcriptText = await getAudioTranscript(videoId);
        source = 'audio';
        console.log(`  ✓ Got audio transcript (${transcriptText.length} chars)`);
      } catch (audioErr) {
        console.log(`  ✗ Audio fallback failed: ${audioErr.message}`);
        return res.status(422).json({
          error: 'Could not extract content from this video. It may be private, age-restricted, or have no available audio.',
        });
      }
    }

    // Step 3: Summarize with Groq (Llama 3.3 70B — FREE)
    console.log('  → Generating summary with Groq (Llama 3.3)...');
    const summary = await summarize(transcriptText, { title, format });
    console.log('  ✓ Summary generated');

    res.json({ summary, source });
  } catch (err) {
    console.error('  ✗ Unexpected error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Start ──────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 YT Summarizer backend running on http://localhost:${PORT}`);
  console.log(`   Engine: Groq Llama 3.3 70B (FREE)`);
  console.log(`   Health check: http://localhost:${PORT}/api/health\n`);

  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.startsWith('gsk_your')) {
    console.log('⚠️  WARNING: Set your GROQ_API_KEY in the .env file!');
    console.log('   Get a free key at: https://console.groq.com/keys\n');
  }
});
