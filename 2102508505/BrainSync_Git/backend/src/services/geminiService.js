import { GoogleGenAI } from '@google/genai';
import { config } from '../config/env.js';

/**
 * Helper to get an initialized GoogleGenAI instance or null
 */
const getGeminiClient = () => {
  const apiKey = (config.geminiApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('placeholder') || apiKey === '') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

/**
 * Candidate models with graceful fallback
 */
const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];

async function generateWithFallback(ai, contents) {
  let lastError = null;
  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await ai.models.generateContent({ model, contents });
      if (response && response.text) {
        return { text: response.text, model };
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('All candidate Gemini models failed.');
}

/**
 * Explain an academic concept or homework question
 */
export const explainAcademicConcept = async ({ question, subject, context }) => {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Gemini API key is not configured. Please add GEMINI_API_KEY to your environment variables (obtain a free key from Google AI Studio: https://aistudio.google.com/app/apikey).'
    );
  }

  const prompt = `You are BrainSync's AI Academic Study Tutor, an expert university professor and peer tutor in engineering and computer science.
Subject: ${subject || 'General Computer Science & Engineering'}
${context ? `Additional Context: ${context}` : ''}

Question / Topic to explain:
"${question}"

Provide a thorough, well-structured academic explanation formatted in GitHub-flavored Markdown:
1. **Core Concept Overview**: High-level intuitive summary in 2-3 sentences.
2. **Detailed Step-by-Step Breakdown**: Technical explanation, mechanics, or algorithm flow.
3. **Concrete Example or Code Snippet**: A practical code example (C++, Python, Java, or SQL) or numerical walkthrough where relevant.
4. **Key Takeaway / Exam Tip**: Common pitfalls, edge cases, or what examiners frequently test.`;

  try {
    const { text, model } = await generateWithFallback(ai, prompt);
    const explanation = text || 'Unable to generate explanation at this time.';
    return {
      success: true,
      question,
      subject: subject || 'General',
      explanation,
      model,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Gemini API explain error:', error);
    // Fallback model if 2.5-flash has temporary capacity limits
    if (error.status === 429 || error.message?.includes('RESOURCE_EXHAUSTED')) {
      throw new Error('Gemini API rate limit reached. Please wait a moment and try again.');
    }
    throw new Error(`Gemini AI service error: ${error.message || 'Failed to generate explanation.'}`);
  }
};

/**
 * Summarize academic study notes, past papers, or cheatsheets
 */
export const summarizeStudyNotes = async ({ text, title, subject, target_length }) => {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Gemini API key is not configured. Please add GEMINI_API_KEY to your environment variables (obtain a free key from Google AI Studio: https://aistudio.google.com/app/apikey).'
    );
  }

  const lengthInstruction =
    target_length === 'detailed'
      ? 'Provide a comprehensive multi-section study guide.'
      : 'Provide a concise, high-yield revision summary.';

  const prompt = `You are BrainSync's Academic Summarizer. Analyze the following academic material:
${title ? `Document Title: ${title}` : ''}
${subject ? `Subject: ${subject}` : ''}
${lengthInstruction}

Source Notes / Study Material:
"""
${text}
"""

Format your response in structured Markdown:
- **Executive Summary**: 3 bullet points summarizing the core thesis.
- **Key Concepts & Definitions**: Terminology explained simply.
- **Formulas / Principles / Architecture**: Crucial formulas, theorems, or diagrams described.
- **Final Exam Cheat-Sheet Takeaways**: 3-5 high-yield points students must remember.`;

  try {
    const { text: summary, model } = await generateWithFallback(ai, prompt);

    return {
      success: true,
      title: title || 'Study Notes',
      subject: subject || 'General',
      summary: summary || 'No summary generated.',
      model,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Gemini API summarize error:', error);
    if (error.status === 429 || error.message?.includes('RESOURCE_EXHAUSTED')) {
      throw new Error('Gemini API rate limit reached. Please wait a moment and try again.');
    }
    throw new Error(`Gemini AI summarization error: ${error.message || 'Failed to summarize text.'}`);
  }
};

/**
 * Generate practice quiz questions from a topic or text
 */
export const generatePracticeQuiz = async ({ topic, subject, count = 3 }) => {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Gemini API key is not configured. Please add GEMINI_API_KEY to your environment variables (obtain a free key from Google AI Studio: https://aistudio.google.com/app/apikey).'
    );
  }

  const questionCount = Math.min(Math.max(Number(count) || 3, 1), 5);

  const prompt = `You are BrainSync's Exam Preparation Engine. Generate exactly ${questionCount} multiple-choice academic practice questions for university students on:
Topic: "${topic}"
Subject: ${subject || 'Computer Science & Engineering'}

CRITICAL REQUIREMENT: Return ONLY valid JSON in the exact schema below, with no markdown code blocks, no backticks, and no extra preamble:
{
  "topic": "${topic}",
  "subject": "${subject || 'Computer Science & Engineering'}",
  "questions": [
    {
      "id": 1,
      "question": "Question text here?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Detailed explanation of why Option A is correct and others are incorrect."
    }
  ]
}`;

  try {
    const { text: rawText, model } = await generateWithFallback(ai, prompt);

    let raw = rawText || '{}';
    // Clean potential markdown backticks
    raw = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // In case of parsing issue, extract first JSON object
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        throw new Error('Failed to parse structured quiz questions from Gemini AI.');
      }
    }

    return {
      success: true,
      ...parsed,
      model,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Gemini API quiz error:', error);
    if (error.status === 429 || error.message?.includes('RESOURCE_EXHAUSTED')) {
      throw new Error('Gemini API rate limit reached. Please wait a moment and try again.');
    }
    throw new Error(`Gemini AI quiz generation error: ${error.message || 'Failed to generate practice quiz.'}`);
  }
};

export default {
  explainAcademicConcept,
  summarizeStudyNotes,
  generatePracticeQuiz,
};
