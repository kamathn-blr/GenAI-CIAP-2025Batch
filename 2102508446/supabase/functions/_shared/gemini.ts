// _shared/gemini.ts
// Centralized Gemini REST API client for all DeadlineAI Edge Functions

export interface GeminiConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
}

export function getGeminiConfig(): GeminiConfig {
  const apiKey = Deno.env.get("GEMINI_API_KEY") ?? "";
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest";
  const baseUrl = (Deno.env.get("GEMINI_BASE_URL") ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  const timeoutMs = parseInt(Deno.env.get("GEMINI_TIMEOUT_MS") ?? "45000");
  const maxRetries = parseInt(Deno.env.get("GEMINI_MAX_RETRIES") ?? "2");
  return { apiKey, model, baseUrl, timeoutMs, maxRetries };
}

export class GeminiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "GeminiError";
  }
}

export class GeminiAuthError extends GeminiError {}
export class GeminiRateLimitError extends GeminiError {}
export class GeminiModelNotFoundError extends GeminiError {}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function generateContent(
  prompt: string,
  options: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
    model?: string;
    apiKey?: string;
  } = {}
): Promise<string> {
  const config = getGeminiConfig();
  const key = options.apiKey ?? config.apiKey;

  if (!key || key === "YOUR_GEMINI_API_KEY") {
    throw new GeminiAuthError(401, "GEMINI_API_KEY is not configured in Edge Function secrets.");
  }

  let targetModel = options.model ?? config.model;
  const baseUrl = config.baseUrl;

  const payload: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: options.temperature ?? 0.3,
      maxOutputTokens: options.maxOutputTokens ?? 2048,
    },
  };

  if (options.systemInstruction) {
    payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
  }

  let attempt = 0;
  while (true) {
    const endpoint = `${baseUrl}/models/${targetModel}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": key,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.status === 200) {
        const data = await res.json();

        const blockReason = data?.promptFeedback?.blockReason;
        if (blockReason) {
          throw new GeminiError(200, `Prompt blocked by safety filter: ${blockReason}`);
        }

        const candidates = data?.candidates ?? [];
        if (!candidates.length) {
          throw new GeminiError(200, "Gemini returned no response candidates.");
        }

        const finishReason = candidates[0]?.finishReason;
        if (["SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT"].includes(finishReason)) {
          throw new GeminiError(200, `Response blocked: ${finishReason}`);
        }

        const parts: string[] = (candidates[0]?.content?.parts ?? [])
          .filter((p: { text?: string }) => typeof p.text === "string" && p.text.trim())
          .map((p: { text: string }) => p.text.trim());

        if (!parts.length) {
          throw new GeminiError(200, "Gemini returned an empty text response.");
        }

        return parts.join("\n").trim();
      }

      if (res.status === 401 || res.status === 403) {
        throw new GeminiAuthError(res.status, `Gemini authentication failed (HTTP ${res.status}). Check GEMINI_API_KEY secret.`);
      }

      if (res.status === 404 && targetModel !== "gemini-flash-lite-latest") {
        // Model not found — try fallback once
        console.warn(`Gemini model '${targetModel}' returned 404. Falling back to gemini-flash-lite-latest.`);
        targetModel = "gemini-flash-lite-latest";
        attempt++;
        continue;
      }

      if (res.status === 404) {
        throw new GeminiModelNotFoundError(404, `Gemini model '${targetModel}' not found (HTTP 404).`);
      }

      if (res.status === 429 || res.status === 500 || res.status === 503) {
        if (attempt < config.maxRetries) {
          attempt++;
          const wait = Math.pow(2, attempt) * 500;
          console.warn(`Gemini HTTP ${res.status}. Retry ${attempt}/${config.maxRetries} in ${wait}ms...`);
          await sleep(wait);
          continue;
        }
        if (res.status === 429) {
          throw new GeminiRateLimitError(429, "Gemini rate limit exceeded. Try again shortly.");
        }
        throw new GeminiError(res.status, `Gemini server error (HTTP ${res.status}).`);
      }

      const body = await res.text().catch(() => "");
      throw new GeminiError(res.status, `Gemini unexpected response (HTTP ${res.status}): ${body.slice(0, 200)}`);
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof GeminiError) throw err;
      if ((err as Error).name === "AbortError") {
        if (attempt < config.maxRetries) {
          attempt++;
          const wait = Math.pow(2, attempt) * 500;
          console.warn(`Gemini timeout. Retry ${attempt}/${config.maxRetries} in ${wait}ms...`);
          await sleep(wait);
          continue;
        }
        throw new GeminiError(0, `Gemini request timed out after ${config.timeoutMs}ms.`);
      }
      throw new GeminiError(0, `Network error calling Gemini: ${(err as Error).message}`);
    }
  }
}
