/**
 * Audio Transcription Service
 * Falls back to downloading audio and transcribing with Groq Whisper (FREE).
 * Uses direct fetch — no SDK needed.
 *
 * Requires: yt-dlp installed on the system
 *   Install: pip install yt-dlp  OR  winget install yt-dlp
 */

const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const os = require('os');

const execAsync = promisify(exec);

/**
 * Download audio from YouTube and transcribe using Groq Whisper (free).
 * @param {string} videoId - YouTube video ID
 * @returns {Promise<string>} - Transcribed text
 */
async function getAudioTranscript(videoId) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.includes('your-groq-key-here')) {
    throw new Error('GROQ_API_KEY is not set in .env');
  }

  const tmpDir = os.tmpdir();
  // Use a clean filename without special chars, and let yt-dlp pick the extension
  const baseName = `ytsumm_${videoId}`;
  const outputTemplate = path.join(tmpDir, baseName);

  // Clean up any previous downloads for this video
  cleanupFiles(tmpDir, baseName);

  try {
    // Step 1: Download audio using yt-dlp
    console.log('    → Downloading audio with yt-dlp...');

    // Validate videoId to prevent command injection (only allow alphanumeric, hyphens, underscores)
    if (!/^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) {
      throw new Error('Invalid video ID format');
    }

    // Use exec (not execFile) for better Windows compatibility
    // --extract-audio + --audio-format mp3 ensures a consistent output format
    const cmd = `yt-dlp --extract-audio --audio-format mp3 --audio-quality 5 -o "${outputTemplate}.%(ext)s" --no-playlist "https://www.youtube.com/watch?v=${videoId}"`;

    const { stdout, stderr } = await execAsync(cmd, { timeout: 180000 });
    console.log('    → yt-dlp output:', stdout.slice(-200));
    if (stderr) console.log('    → yt-dlp stderr:', stderr.slice(-200));

    // Find the downloaded file (yt-dlp may add extension)
    const audioPath = findDownloadedFile(tmpDir, baseName);

    if (!audioPath) {
      throw new Error(`Audio download produced no file. yt-dlp output: ${stdout.slice(-300)}`);
    }

    const stats = fs.statSync(audioPath);
    console.log(`    → Audio file: ${path.basename(audioPath)} (${(stats.size / 1024 / 1024).toFixed(1)}MB)`);

    if (stats.size > 25 * 1024 * 1024) {
      throw new Error('Audio file exceeds 25MB Whisper limit. Try a shorter video.');
    }

    // Step 2: Transcribe with Groq Whisper (FREE)
    console.log('    → Transcribing with Groq Whisper (free)...');

    const fileBuffer = fs.readFileSync(audioPath);
    const ext = path.extname(audioPath).slice(1) || 'mp3';
    const mimeType = ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg';
    const boundary = '----FormBoundary' + Math.random().toString(36).slice(2);

    const bodyParts = [];
    bodyParts.push(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="audio.${ext}"\r\nContent-Type: ${mimeType}\r\n\r\n`);
    bodyParts.push(fileBuffer);
    bodyParts.push('\r\n');
    bodyParts.push(`--${boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3\r\n`);
    bodyParts.push(`--${boundary}\r\nContent-Disposition: form-data; name="response_format"\r\n\r\ntext\r\n`);
    bodyParts.push(`--${boundary}--\r\n`);

    const body = Buffer.concat(bodyParts.map(part =>
      typeof part === 'string' ? Buffer.from(part) : part
    ));

    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: body,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Groq API error ${response.status}: ${err}`);
    }

    const transcription = await response.text();

    if (!transcription || transcription.length < 50) {
      throw new Error('Whisper returned insufficient text');
    }

    return transcription;
  } finally {
    cleanupFiles(tmpDir, baseName);
  }
}

/**
 * Find the downloaded audio file (yt-dlp may use different extensions)
 */
function findDownloadedFile(dir, baseName) {
  const extensions = ['.mp3', '.m4a', '.webm', '.opus', '.ogg', '.wav'];
  for (const ext of extensions) {
    const filePath = path.join(dir, baseName + ext);
    if (fs.existsSync(filePath)) return filePath;
  }

  // Also check for files that start with the baseName (yt-dlp sometimes appends)
  try {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (file.startsWith(baseName)) {
        return path.join(dir, file);
      }
    }
  } catch {}

  return null;
}

/**
 * Clean up any temp files from previous downloads
 */
function cleanupFiles(dir, baseName) {
  try {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (file.startsWith(baseName)) {
        fs.unlinkSync(path.join(dir, file));
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

module.exports = { getAudioTranscript };
