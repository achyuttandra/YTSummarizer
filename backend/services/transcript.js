/**
 * Transcript Service
 * Extracts captions/subtitles from YouTube videos.
 * Tries the youtube-transcript package first, then falls back to
 * scraping YouTube's page directly for transcript data.
 */

const { YoutubeTranscript } = require('youtube-transcript');

/**
 * Get the transcript text for a YouTube video.
 * Tries multiple methods for reliability.
 * @param {string} videoId - YouTube video ID
 * @returns {Promise<string>} - Full transcript text
 */
async function getTranscript(videoId) {
  // Method 1: youtube-transcript package
  try {
    const items = await YoutubeTranscript.fetchTranscript(videoId);
    if (items && items.length > 0) {
      const text = items.map((item) => item.text).join(' ');
      const cleaned = cleanTranscript(text);
      if (cleaned.length >= 50) {
        console.log('    (used youtube-transcript package)');
        return cleaned;
      }
    }
  } catch (err) {
    console.log(`    (youtube-transcript failed: ${err.message})`);
  }

  // Method 2: Direct fetch from YouTube's timedtext API
  try {
    const text = await fetchTranscriptDirect(videoId);
    if (text && text.length >= 50) {
      console.log('    (used direct YouTube fetch)');
      return text;
    }
  } catch (err) {
    console.log(`    (direct fetch failed: ${err.message})`);
  }

  throw new Error('No transcript available for this video');
}

/**
 * Directly fetch transcript from YouTube page.
 * Parses the video page HTML to find caption track URLs.
 */
async function fetchTranscriptDirect(videoId) {
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  if (!response.ok) {
    throw new Error(`YouTube returned ${response.status}`);
  }

  const html = await response.text();

  // Find caption tracks in the page data
  const captionMatch = html.match(/"captionTracks":\s*(\[.*?\])/);
  if (!captionMatch) {
    throw new Error('No caption tracks found in page');
  }

  let captionTracks;
  try {
    captionTracks = JSON.parse(captionMatch[1]);
  } catch {
    throw new Error('Failed to parse caption tracks');
  }

  if (!captionTracks || captionTracks.length === 0) {
    throw new Error('No caption tracks available');
  }

  // Prefer English, then auto-generated, then first available
  const track =
    captionTracks.find(t => t.languageCode === 'en' && !t.kind) ||
    captionTracks.find(t => t.languageCode === 'en') ||
    captionTracks[0];

  if (!track || !track.baseUrl) {
    throw new Error('No usable caption track found');
  }

  // Fetch the actual transcript XML
  const captionUrl = track.baseUrl + '&fmt=json3';
  const captionRes = await fetch(captionUrl);

  if (!captionRes.ok) {
    throw new Error(`Caption fetch failed: ${captionRes.status}`);
  }

  const captionData = await captionRes.json();

  if (!captionData.events) {
    throw new Error('No events in caption data');
  }

  // Extract text from caption events
  const segments = captionData.events
    .filter(e => e.segs)
    .map(e => e.segs.map(s => s.utf8).join(''))
    .filter(t => t.trim());

  const text = segments.join(' ');
  return cleanTranscript(text);
}

/**
 * Clean up transcript text.
 */
function cleanTranscript(text) {
  return text
    .replace(/\[Music\]/gi, '')
    .replace(/\[Applause\]/gi, '')
    .replace(/\[Laughter\]/gi, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { getTranscript };
