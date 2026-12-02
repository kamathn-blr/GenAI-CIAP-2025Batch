// Gemini models are tried in order when a model is temporarily unavailable.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const MAX_INPUT_LENGTH = 5000;
const { checkUrl } = require('./_lib/urlChecks');
const { checkMessage } = require('./_lib/messageChecks');
const { deliverWebhook, validateWebhookUrl } = require('./_lib/webhook');
const { authenticate } = require('./_lib/auth');
const { analyzeLocal } = require('./_lib/pipeline');
const { computeScore } = require('./_lib/scoring');
const { gatherEvidence } = require('./_lib/evidence');

function sendJson(res, status, body) {
  res.status(status).json(body);
}

function parseModelJson(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  const client = authenticate(req, res); if (!client) return;

  const { input, webhook_url: webhookUrl, type = 'auto' } = req.body || {};
  if (type !== 'auto' && type !== 'url' && type !== 'message') {
    return sendJson(res, 400, { error: "'type' must be 'url' or 'message'" });
  }
  if (typeof input !== 'string' || !input.trim()) {
    return sendJson(res, 400, { error: 'input must be a non-empty string' });
  }
  if (input.length > MAX_INPUT_LENGTH) {
    return sendJson(res, 400, { error: 'input must be 5000 characters or fewer' });
  }
  if (webhookUrl !== undefined && (typeof webhookUrl !== 'string' || !webhookUrl.trim())) {
    return sendJson(res, 400, { error: 'webhook_url must be a non-empty string when provided' });
  }
  if (webhookUrl) {
    const webhookCheck = await validateWebhookUrl(webhookUrl);
    if (!webhookCheck.valid) return sendJson(res, 400, { error: `Invalid webhook_url: ${webhookCheck.reason}` });
  }
  if (!process.env.GEMINI_API_KEY) return sendJson(res, 500, { error: 'Server configuration error' });

  const local = analyzeLocal(input, type), findings = local.findings, signals = local.signals, effectiveType = local.type;
  const evidenceItems = effectiveType === 'url' ? [await gatherEvidence(input)] : await Promise.all((String(input).match(/https?:\/\/[^\s<>"']+/gi) || []).slice(0, 3).map(gatherEvidence));
  const evidence = effectiveType === 'url' ? evidenceItems[0].evidence : { urls: evidenceItems.map((item) => item.evidence) };
  evidenceItems.forEach((item) => { findings.push(...item.findings); signals.push(...item.signals); });
  const prompt = `You are a careful, conservative phishing analyst. Use ONLY the evidence given. Do not guess whether a site exists or what its reputation is. Absence of evidence is not evidence of phishing. Do NOT call something suspicious merely because it is unfamiliar, long, uses http, has a query string or a subdomain. Score rubric: 0-20 no evidence of harm; 21-40 minor oddities only; 41-69 several real warning signs; 70-100 clear impersonation, credential theft, scam or malware. Every reason must cite specific provided evidence or text. The evidence below was gathered by automated checks; unknown means the check could not run and is NOT a warning sign. Reply ONLY JSON {"verdict":"safe|suspicious|phishing","score":0-100,"reasons":["..."],"advice":"..."}. Evidence: ${JSON.stringify({ type: effectiveType, findings, signals, evidence, input })}`;

  let geminiStatus = 0;
  let details = 'No Gemini model was available';

  for (let index = 0; index < MODELS.length; index += 1) {
    const model = MODELS[index];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0,
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  verdict: { type: 'STRING', enum: ['safe', 'suspicious', 'phishing'] },
                  score: { type: 'INTEGER' },
                  reasons: { type: 'ARRAY', items: { type: 'STRING' } },
                  advice: { type: 'STRING' }
                },
                required: ['verdict', 'score', 'reasons', 'advice']
              }
            }
          }),
          signal: AbortSignal.timeout(20000)
        }
      );

      if (!response.ok) {
        geminiStatus = response.status;
        details = await response.text();
        console.error(`Gemini ${model} error (${geminiStatus}) for ${client.name}:`, details);
        if ((geminiStatus === 429 || geminiStatus === 503) && index < MODELS.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }
        break;
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      let result;
      try {
        result = parseModelJson(text);
      } catch (error) {
        geminiStatus = response.status;
        details = `Invalid JSON response: ${error.message}`;
        console.error(`Gemini ${model} error (${geminiStatus}) for ${client.name}:`, details);
        break;
      }
      // The schema guides Gemini; these defaults safely handle any imperfect output.
      result = {
        verdict: ['safe', 'suspicious', 'phishing'].includes(result?.verdict) ? result.verdict : 'suspicious',
        score: Number.isInteger(result?.score) ? Math.max(0, Math.min(100, result.score)) : 0,
        reasons: Array.isArray(result?.reasons) && result.reasons.every((item) => typeof item === 'string') ? result.reasons : [],
        advice: typeof result?.advice === 'string' ? result.advice : ''
      };
      const combined = computeScore({ findings, signals, type: effectiveType, geminiResult: result });
      result = { ...result, ...combined, advice: combined.verdict === 'safe' && /(danger|block|do not|phish)/i.test(result.advice) ? 'No strong warning signs were found. Stay cautious with unexpected requests.' : result.advice };
      const responseBody = { type: effectiveType, input, findings, signals, evidence, result, ...(local.type_adjusted ? { type_adjusted: true, requested_type: local.requested_type } : {}) };
      if (webhookUrl) {
        const delivery = await deliverWebhook(webhookUrl, 'analysis.completed', responseBody);
        responseBody.webhook = { delivered: delivery.delivered, status: delivery.status, delivery_id: delivery.deliveryId };
      }
      return sendJson(res, 200, responseBody);
    } catch (error) {
      geminiStatus = 0;
      details = error.message;
      console.error(`Gemini ${model} request error for ${client.name}:`, details);
      if (index < MODELS.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
    }
  }

  return sendJson(res, 502, { error: 'Gemini analysis service failed', gemini_status: geminiStatus, details });
};
