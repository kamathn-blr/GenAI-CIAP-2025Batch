require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const store = require('./store');
const gemini = require('./gemini');
const prompts = require('./prompts');
const webhooks = require('./webhooks');
const { runTests, validateTests } = require('./runner');
const { SCOPES, createKey, listKeys, revokeKey, requireAdmin, requireKey, err } = require('./auth');
const openapi = require('./openapi');

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '200kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const ok = (res, data, status = 200, extra = {}) => res.status(status).json({ success: true, data, ...extra });
const MAX_SPEC = 30000;

function getSpec(req, res) {
  const { spec } = req.body || {};
  if (spec == null || spec === '') { err(res, 400, 'missing_spec', 'Body must include "spec" (string or JSON object)'); return null; }
  const len = (typeof spec === 'string' ? spec : JSON.stringify(spec)).length;
  if (len > MAX_SPEC) { err(res, 413, 'spec_too_large', `Spec exceeds ${MAX_SPEC} characters`); return null; }
  return spec;
}

// ---------- public ----------
app.get('/health', (req, res) => ok(res, {
  status: 'ok', model: gemini.model(), storage: store.backend,
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
}));

// Optional shared demo key so the web UI works without typing a key.
app.get('/api/demo-key', (req, res) => {
  const k = process.env.DEMO_API_KEY;
  if (!k) return err(res, 404, 'not_found', 'No demo key configured');
  ok(res, { apiKey: k });
});


app.get('/api/openapi.json', (req, res) => res.json(openapi));
// Embedded (not read from disk) so it also works inside a Vercel serverless bundle.
const DOCS_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>API Docs</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css"></head>
<body><div id="swagger"></div>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger', persistAuthorization: true });</script>
</body></html>`;
app.get('/api/docs', (req, res) => res.type('html').send(DOCS_HTML));

// ---------- admin: API key management ----------
app.post('/api/v1/keys', requireAdmin, async (req, res, next) => {
  try {
    const { name, scopes } = req.body || {};
    if (scopes && (!Array.isArray(scopes) || scopes.some((s) => !SCOPES.includes(s)))) {
      return err(res, 422, 'invalid_scopes', `scopes must be a subset of ${SCOPES.join(', ')}`);
    }
    const { rawKey, record } = await createKey({ name, scopes });
    const { hash, ...pub } = record;
    ok(res, { ...pub, apiKey: rawKey, note: 'Store this key now; it cannot be retrieved again.' }, 201);
  } catch (e) { next(e); }
});
app.get('/api/v1/keys', requireAdmin, async (req, res, next) => {
  try { ok(res, await listKeys()); } catch (e) { next(e); }
});
app.delete('/api/v1/keys/:id', requireAdmin, async (req, res, next) => {
  try {
    (await revokeKey(req.params.id)) ? ok(res, { id: req.params.id, revoked: true }) : err(res, 404, 'not_found', 'Key not found');
  } catch (e) { next(e); }
});

// ---------- GenAI endpoints ----------
async function emit(req, event, data) {
  const deliveries = await webhooks.dispatch(req.apiKey, event, data).catch(() => []);
  return deliveries.length ? { webhooks: deliveries.map(({ deliveryId, ok, status }) => ({ deliveryId, ok, status })) } : {};
}

app.post('/api/v1/docs/generate', requireKey('docs'), async (req, res, next) => {
  try {
    const spec = getSpec(req, res); if (spec === null) return;
    const { audience, includeExamples } = req.body;
    const { system, prompt } = prompts.docs({ spec, audience, includeExamples });
    const markdown = await gemini.generate({ system, prompt, temperature: 0.4 });
    const id = 'doc_' + crypto.randomBytes(5).toString('hex');
    const data = { id, format: 'markdown', model: gemini.model(), content: markdown };
    await store.set(`result:${id}`, { owner: req.apiKey.id, data }, 86400);
    ok(res, data, 200, await emit(req, 'docs.generated', { id, chars: markdown.length }));
  } catch (e) { next(e); }
});

app.post('/api/v1/tests/generate', requireKey('tests'), async (req, res, next) => {
  try {
    const spec = getSpec(req, res); if (spec === null) return;
    const count = Math.min(Math.max(parseInt(req.body.count, 10) || 8, 1), 20);
    const { system, prompt } = prompts.tests({ spec, count, focus: req.body.focus });
    const out = await gemini.generateJson({ system, prompt, temperature: 0.4 });
    const tests = Array.isArray(out) ? out : out.tests;
    const problem = validateTests(tests);
    if (problem) return err(res, 502, 'invalid_model_output', `Model produced unusable tests: ${problem}. Retry the request.`);
    const id = 'tg_' + crypto.randomBytes(5).toString('hex');
    await store.set(`result:${id}`, { owner: req.apiKey.id, data: { id, tests } }, 86400);
    ok(res, { id, model: gemini.model(), count: tests.length, tests }, 200, await emit(req, 'tests.generated', { id, count: tests.length }));
  } catch (e) { next(e); }
});

app.post('/api/v1/tests/run', requireKey('tests'), async (req, res, next) => {
  try {
    const { baseUrl, tests, headers, analyzeFailures } = req.body || {};
    if (!baseUrl) return err(res, 400, 'missing_base_url', 'Body must include "baseUrl"');
    const problem = validateTests(tests);
    if (problem) return err(res, 422, 'invalid_tests', problem);
    const report = await runTests({ baseUrl, tests, headers });
    const id = 'run_' + crypto.randomBytes(5).toString('hex');
    let analysis = null;
    if (analyzeFailures && report.summary.failed > 0) {
      try {
        const failed = report.results.filter((r) => !r.passed);
        const { system, prompt } = prompts.failureAnalysis({ results: failed });
        analysis = await gemini.generate({ system, prompt });
      } catch (e) { analysis = `Analysis unavailable: ${e.message}`; }
    }
    const data = { id, baseUrl, ...report, analysis };
    await store.set(`result:${id}`, { owner: req.apiKey.id, data }, 86400);
    ok(res, data, 200, await emit(req, 'tests.completed', { id, ...report.summary }));
  } catch (e) { next(e); }
});

app.post('/api/v1/spec/review', requireKey('docs'), async (req, res, next) => {
  try {
    const spec = getSpec(req, res); if (spec === null) return;
    const { system, prompt } = prompts.review({ spec });
    const review = await gemini.generateJson({ system, prompt, temperature: 0.2 });
    const id = 'rev_' + crypto.randomBytes(5).toString('hex');
    await store.set(`result:${id}`, { owner: req.apiKey.id, data: { id, ...review } }, 86400);
    ok(res, { id, model: gemini.model(), ...review }, 200, await emit(req, 'spec.reviewed', { id, score: review.score }));
  } catch (e) { next(e); }
});

app.get('/api/v1/results/:id', requireKey(), async (req, res, next) => {
  try {
    const r = await store.get(`result:${req.params.id}`);
    // 404 (not 403) for other owners' results so IDs can't be probed
    if (!r || r.owner !== req.apiKey.id) return err(res, 404, 'not_found', 'Result not found or expired (results live 24h)');
    ok(res, r.data);
  } catch (e) { next(e); }
});

// ---------- webhooks ----------
app.post('/api/v1/webhooks', requireKey('webhooks'), async (req, res, next) => {
  try {
    const { url, events } = req.body || {};
    if (!url) return err(res, 400, 'missing_url', 'Body must include "url"');
    if (events && !Array.isArray(events)) return err(res, 422, 'invalid_events', '"events" must be an array');
    const w = await webhooks.register(req.apiKey, { url, events });
    ok(res, { ...w, note: 'Store the secret now; it is not shown again. Verify X-Webhook-Signature = sha256 HMAC of "<timestamp>.<rawBody>".' }, 201);
  } catch (e) { next(e); }
});
app.get('/api/v1/webhooks', requireKey('webhooks'), async (req, res, next) => {
  try { ok(res, { events: webhooks.EVENTS, webhooks: await webhooks.list(req.apiKey) }); } catch (e) { next(e); }
});
app.delete('/api/v1/webhooks/:id', requireKey('webhooks'), async (req, res, next) => {
  try {
    (await webhooks.remove(req.apiKey, req.params.id)) ? res.status(204).end() : err(res, 404, 'not_found', 'Webhook not found');
  } catch (e) { next(e); }
});
app.post('/api/v1/webhooks/:id/test', requireKey('webhooks'), async (req, res, next) => {
  try {
    const w = await webhooks.get(req.apiKey, req.params.id);
    if (!w) return err(res, 404, 'not_found', 'Webhook not found');
    const d = await webhooks.deliver(w, 'webhook.ping', { message: 'ping from api-doc-test-assistant' });
    ok(res, d, d.ok ? 200 : 502);
  } catch (e) { next(e); }
});

// ---------- errors ----------
app.use('/api', (req, res) => err(res, 404, 'not_found', `No route for ${req.method} ${req.originalUrl}`));
app.use((e, req, res, next) => {
  if (e.type === 'entity.parse.failed') return err(res, 400, 'invalid_json', 'Request body is not valid JSON');
  if (e.type === 'entity.too.large') return err(res, 413, 'payload_too_large', 'Request body too large');
  if (e.status && e.status < 500) return err(res, e.status, e.code || 'bad_request', e.message);
  if (e.status === 429) { res.set('Retry-After', '30'); return err(res, 429, e.code, 'Upstream Gemini quota hit. Try again shortly.'); }
  if (e.status) return err(res, e.status, e.code || 'upstream_error', e.message);
  console.error(e);
  err(res, 500, 'internal_error', 'Unexpected server error');
});

module.exports = app;