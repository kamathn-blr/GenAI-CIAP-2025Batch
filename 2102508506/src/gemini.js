// Direct Gemini REST integration (no SDK) - Google AI Studio free tier.
// Tries GEMINI_MODEL first, then each model in GEMINI_FALLBACK_MODELS (comma separated).
const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const FALLBACKS = () =>
  (process.env.GEMINI_FALLBACK_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
const ENDPOINT = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 45000;

class GeminiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function callOnce({ system, prompt, json, temperature, model }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError('GEMINI_API_KEY is not configured on the server', 503, 'gemini_not_configured');

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: temperature ?? 0.3,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(ENDPOINT(model || MODEL()), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || `Gemini returned ${r.status}`;
      throw new GeminiError(msg, r.status === 429 ? 429 : 502, r.status === 429 ? 'gemini_quota' : 'gemini_error');
    }
    const cand = data.candidates?.[0];
    const text = cand?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new GeminiError(`Gemini returned no content (finishReason: ${cand?.finishReason || 'unknown'})`, 502, 'gemini_empty');
    return text;
  } catch (e) {
    if (e.name === 'AbortError') throw new GeminiError('Gemini request timed out', 504, 'gemini_timeout');
    throw e;
  } finally { clearTimeout(t); }
}

// Try each configured model in order; stop at the first success.
async function generate(opts) {
  const models = [MODEL(), ...FALLBACKS()];
  let lastErr;
  for (const m of models) {
    try {
      return await callOnce({ ...opts, model: m });
    } catch (e) {
      lastErr = e;
      if (e.code === 'gemini_not_configured') throw e; // no point trying other models
      console.warn(`Gemini model ${m} failed (${e.code}): ${e.message}`);
    }
  }
  throw lastErr;
}

async function generateJson(opts) {
  const text = await generate({ ...opts, json: true });
  try { return JSON.parse(text); }
  catch {
    const m = text.match(/[\[{][\s\S]*[\]}]/);
    if (m) { try { return JSON.parse(m[0]); } catch (_) { /* fallthrough */ } }
    throw new GeminiError('Gemini returned malformed JSON', 502, 'gemini_bad_json');
  }
}

module.exports = { generate, generateJson, GeminiError, model: MODEL };