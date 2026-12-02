import { NextResponse } from "next/server";

const MAX_BASE64_BYTES = 1.6 * 1024 * 1024;
const OCR_RATE_LIMIT_MAX = 20;
const OCR_RATE_LIMIT_WINDOW_MS = 60_000;
const ipHits = new Map<string, number[]>();

const OCR_PROMPT =
  "Transcribe all text in this image exactly. Write mathematical equations and formulas in LaTeX between $...$ (inline) or $$...$$ (display). Preserve headings, lists and tables as plain text. Describe diagrams in one line as [Diagram: ...]. Return only the transcription.";

const VISION_HINTS = /qwen|vl|vision|llava|scout|maverick|muse/i;
let cachedModels: string[] | null = null;

function checkOcrRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - OCR_RATE_LIMIT_WINDOW_MS;
  const hits = (ipHits.get(ip) ?? []).filter((ts) => ts > windowStart);
  if (hits.length >= OCR_RATE_LIMIT_MAX) {
    ipHits.set(ip, hits);
    return false;
  }
  hits.push(now);
  ipHits.set(ip, hits);
  return true;
}

async function getAvailableModels(baseUrl: string, apiKey: string): Promise<string[]> {
  if (cachedModels) return cachedModels;

  const res = await fetch(`${baseUrl}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    console.error(`[PaperGen OCR] Failed to list models (${res.status})`);
    return [];
  }
  const data = await res.json().catch(() => null);
  const ids: string[] = Array.isArray(data?.data)
    ? data.data.map((m: { id?: string }) => m.id).filter(Boolean)
    : [];

  cachedModels = ids;
  console.log("[PaperGen OCR] Available models:", ids);
  return ids;
}

function pickVisionModel(models: string[]): string | null {
  return models.find((id) => VISION_HINTS.test(id)) ?? null;
}

async function callVisionModel(
  baseUrl: string,
  apiKey: string,
  model: string,
  dataUrl: string
) {
  return fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 2048,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: OCR_PROMPT },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkOcrRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many OCR requests. Please wait a minute and try again." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  try {
    const apiKey =
      process.env.LLM_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim();
    const baseUrl =
      process.env.LLM_BASE_URL?.trim().replace(/\/+$/, "") ||
      "https://api.groq.com/openai/v1";

    if (!apiKey) {
      return NextResponse.json(
        { error: "Image reading is temporarily unavailable. Please paste the text instead." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const image = typeof body?.image === "string" ? body.image.trim() : "";

    if (!image) {
      return NextResponse.json(
        { error: "Field 'image' (base64 JPEG) is required." },
        { status: 400 }
      );
    }

    if (image.length > MAX_BASE64_BYTES * 1.4) {
      return NextResponse.json(
        { error: "Image is too large. Please use a smaller image (max 1.5 MB)." },
        { status: 413 }
      );
    }

    const dataUrl = image.startsWith("data:")
      ? image
      : `data:image/jpeg;base64,${image}`;

    let model = process.env.LLM_VISION_MODEL?.trim() || "";
    if (!model) {
      const models = await getAvailableModels(baseUrl, apiKey);
      const fallback = pickVisionModel(models);
      if (!fallback) {
        return NextResponse.json(
          { error: "Image reading is temporarily unavailable. Please paste the text instead." },
          { status: 503 }
        );
      }
      model = fallback;
      console.log(`[PaperGen OCR] Selected vision model: ${model}`);
    }

    let res = await callVisionModel(baseUrl, apiKey, model, dataUrl);

    if (res.status === 404) {
      const models = await getAvailableModels(baseUrl, apiKey);
      const fallback = pickVisionModel(models.filter((id) => id !== model));
      if (fallback) {
        console.log(`[PaperGen OCR] Model "${model}" returned 404; retrying with "${fallback}"`);
        res = await callVisionModel(baseUrl, apiKey, fallback, dataUrl);
      }
    }

    if (res.status === 429) {
      const retryAfter = res.headers.get("retry-after") || "10";
      return NextResponse.json(
        { error: "Rate limit reached. Retrying shortly." },
        { status: 429, headers: { "Retry-After": retryAfter } }
      );
    }

    if (!res.ok) {
      console.error(`[PaperGen OCR] Provider error (${res.status})`);
      return NextResponse.json(
        { error: "Image reading is temporarily unavailable. Please paste the text instead." },
        { status: 503 }
      );
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || "";

    return NextResponse.json({ text });
  } catch (err) {
    console.error("[PaperGen OCR] Unexpected error:", err);
    return NextResponse.json(
      { error: "Image reading is temporarily unavailable. Please paste the text instead." },
      { status: 503 }
    );
  }
}
