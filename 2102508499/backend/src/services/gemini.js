
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";

if (!apiKey) {
  console.error("GEMINI_API_KEY is missing in backend/.env");
}

const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 60000,
        retryOptions: {
          attempts: 1
        }
      }
    })
  : null;

function getErrorStatus(error) {
  if (Number.isFinite(Number(error?.status))) {
    return Number(error.status);
  }

  try {
    const parsed = JSON.parse(error?.message || "{}");
    return Number(parsed?.error?.code || parsed?.code || 0);
  } catch {
    return 0;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function askGemini(prompt) {
  if (!ai) {
    throw new Error("Gemini API key is missing. Check backend/.env");
  }

  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      console.log(`Sending request to Gemini (attempt ${attempt})...`);
      console.log("Model:", model);

      const response = await ai.models.generateContent({
        model,
        contents: prompt
      });

      const answer = response.text;

      if (!answer || !answer.trim()) {
        throw new Error("Gemini returned an empty response.");
      }

      console.log("Gemini response received successfully.");
      return answer.trim();

    } catch (error) {
      const status = getErrorStatus(error);

      console.error("Gemini API failed:", {
        status,
        attempt,
        message: error.message
      });

      const retryable = [408, 429, 500, 502, 503, 504].includes(status);

      if (!retryable || attempt === maxAttempts) {
        const finalError = new Error(
          status === 503
            ? "Gemini is temporarily unavailable. Please try again shortly."
            : status === 429
            ? "Gemini rate limit or quota reached. Please try again later."
            : status === 504
            ? "Gemini request timed out. Please try again."
            : error.message || "Gemini API request failed."
        );

        finalError.status = status || 502;
        throw finalError;
      }

      const delay = Math.min(1000 * (2 ** (attempt - 1)), 8000);

      console.log(`Retrying Gemini in ${delay / 1000} seconds...`);
      await sleep(delay);
    }
  }
}

// Generate and parse JSON
export async function askGeminiJSON(prompt) {
  const responseText = await askGemini(`
${prompt}

IMPORTANT:
Return only valid JSON.
Do not include Markdown code fences.
Do not include explanations outside the JSON.
`);

  let cleaned = responseText
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace !== -1 && lastBrace !== -1) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }
}

export default askGemini;
