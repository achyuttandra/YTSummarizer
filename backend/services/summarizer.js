/**
 * Summarizer Service
 * Uses Groq API (FREE) with Llama 3.3 70B for summarization.
 */

/**
 * Summarize a transcript using Groq (free).
 * @param {string} transcript - Full transcript text
 * @param {Object} options
 * @param {string} options.title - Video title
 * @param {string} options.format - 'paragraph' or 'bullets'
 * @returns {Promise<string>} - Summary text
 */
async function summarize(transcript, { title = '', format = 'paragraph' } = {}) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.includes('your-groq-key-here')) {
    throw new Error('GROQ_API_KEY is not set in .env');
  }

  // Keep transcript within Groq's context limits (~128K for Llama 3.3)
  const maxChars = 100000;
  const truncated = transcript.length > maxChars
    ? transcript.slice(0, maxChars) + '\n\n[Transcript truncated due to length]'
    : transcript;

  const formatInstruction = format === 'bullets'
    ? 'Use bullet points with clear section headers. Group related points together.'
    : 'Write in clear, flowing paragraphs. Use section headers (### Header) to organize.';

  const systemPrompt = `You are an expert video summarizer. Your job is to create clear, comprehensive, and accurate summaries of YouTube videos based on their transcripts.

Guidelines:
- Capture ALL key points, arguments, and conclusions
- Preserve the logical flow and structure of the content
- Include specific data, numbers, or examples mentioned
- Note any actionable advice or takeaways
- ${formatInstruction}
- Keep the summary concise but complete (aim for 15-25% of the original length)
- Start with a 1-2 sentence overview of what the video is about`;

  const userPrompt = title
    ? `Summarize this YouTube video titled "${title}":\n\n${truncated}`
    : `Summarize this YouTube video transcript:\n\n${truncated}`;

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 4096,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Groq API error ${response.status}: ${err.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

module.exports = { summarize };
