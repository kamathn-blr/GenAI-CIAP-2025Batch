import { GoogleGenAI } from '@google/genai';
import { config } from '../config/env.js';

let aiClient = null;

function getAiClient() {
  if (!aiClient && config.geminiApiKey && config.geminiApiKey.trim()) {
    try {
      aiClient = new GoogleGenAI({ apiKey: config.geminiApiKey.trim() });
    } catch (err) {
      console.warn('[AI] Failed to initialize Google Gemini client:', err.message);
      aiClient = null;
    }
  }
  return aiClient;
}

export async function askAiTutor({ prompt, subject = 'Computer Science', topic = 'General' }) {
  if (!config.geminiApiKey || !config.geminiApiKey.trim()) {
    return {
      success: false,
      configured: false,
      error: 'Google Gemini API key is not configured in backend/.env. Please obtain a free API key at https://aistudio.google.com/app/apikey and add GEMINI_API_KEY=your_key to backend/.env.',
    };
  }

  const client = getAiClient();
  if (!client) {
    return {
      success: false,
      configured: false,
      error: 'Google Gemini client could not be initialized with the provided GEMINI_API_KEY.',
    };
  }

  try {
    const systemPrompt = `You are BrainSync's AI Study Assistant for university students studying ${subject}.
Topic: ${topic}
Student question: "${prompt}"

Provide an accurate, clear, pedagogical answer formatted with Markdown.
Include:
1. Direct, intuitive explanation
2. Key mathematical / algorithmic principles (if applicable)
3. Concrete practical example or pseudo-code
4. Common exam pitfalls to avoid`;

    const candidateModels = [
      process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
      'gemini-3.5-flash',
      'gemini-2.5-flash',
    ];

    let lastError = null;
    for (const model of candidateModels) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: systemPrompt,
        });

        if (response && response.text) {
          return {
            success: true,
            configured: true,
            answer: response.text,
            model,
          };
        }
      } catch (err) {
        lastError = err;
      }
    }

    return {
      success: false,
      configured: true,
      error: `Gemini API call failed: ${lastError?.message || 'Received empty response from Gemini model.'}`,
    };
  } catch (err) {
    return {
      success: false,
      configured: true,
      error: `Gemini API call failed: ${err.message}`,
    };
  }
}
