// Automatic checks. Gemini is replaced by a fake answer, so no key is used.
import assert from 'node:assert/strict';
import generate from '../api/v1/generate.js';
import website from '../api/web/generate.js';
import exporter from '../api/v1/export.js';
import health from '../api/v1/health.js';
import receiver from '../api/v1/webhooks/receiver.js';
import testHook from '../api/v1/webhooks/test.js';
import { checkWebhookUrl, sign } from '../lib/webhook.js';
import { toMermaid, validateFlowchart } from '../lib/flowchart.js';

process.env.API_KEYS = 'web:fk_full:generate+export+webhook,guest:fk_guest:export';
process.env.GEMINI_API_KEY = 'fake';
process.env.WEBHOOK_SECRET = 'test-secret';
delete process.env.WEBHOOK_URL;
console.error = () => {};
console.log = ((log) => (...a) => String(a[0]).startsWith('Webhook received') || log(...a))(console.log);

const chart = {
  isProgrammingLogic: true,
  title: 'Even or Odd',
  algorithm: ['Start', 'Read n', 'If n % 2 == 0 print Even, else print Odd', 'Stop'],
  nodes: [
    { id: 'start', type: 'start', label: 'Start' },
    { id: 'in', type: 'input', label: 'Read n' },
    { id: 'd', type: 'decision', label: 'n % 2 == 0 ?' },
    { id: 'e', type: 'output', label: 'Print "Even"' },
    { id: 'o', type: 'output', label: 'Print <Odd> & #1' },
    { id: 'end', type: 'end', label: 'End' },
  ],
  edges: [['start', 'in'], ['in', 'd'], ['d', 'e', 'Yes'], ['d', 'o', 'No'], ['e', 'end'], ['o', 'end']]
    .map(([from, to, label = '']) => ({ from, to, label })),
};

let geminiStatus = 200;
let geminiAnswer = chart;
let lastGeminiRequest;
globalThis.fetch = async (url, options) => {
  assert.ok(String(url).startsWith('https://generativelanguage.googleapis.com/'), `unexpected call to ${url}`);
  lastGeminiRequest = JSON.parse(options.body);
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(geminiAnswer) }] } }] }), { status: geminiStatus });
};

const call = async (handler, body, key = 'fk_full', extra = {}) => {
  const { method = 'POST', headers = {} } = extra;
  const response = await handler.fetch(new Request('http://x/', {
    method,
    headers: { 'Content-Type': 'application/json', ...(key && { 'X-API-Key': key }), ...headers },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  }));
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
};
const logic = { logic: 'Read n and print even or odd' };

assert.equal((await call(health, null, null, { method: 'GET' })).status, 200);
assert.equal((await call(generate, logic, null)).status, 401);
assert.equal((await call(generate, logic, 'wrong')).status, 401);
assert.equal((await call(generate, logic, 'fk_guest')).status, 403);
assert.equal((await call(generate, null, 'fk_full', { method: 'GET' })).status, 405);
assert.equal((await call(generate, null, null, { method: 'OPTIONS' })).status, 204);
assert.equal((await call(generate, '{bad')).status, 400);
assert.equal((await call(generate, { logic: 'a' })).status, 400);
assert.equal((await call(generate, logic, 'fk_full', { headers: { 'Content-Type': 'text/plain' } })).status, 415);

const ok = await call(generate, logic);
assert.equal(ok.status, 200);
assert.equal(ok.data.webhook, null);
assert.ok(ok.data.flowchart.mermaid.startsWith('flowchart TD'));
assert.ok(lastGeminiRequest.generationConfig.responseFormat.text.schema);

geminiAnswer = { isProgrammingLogic: false, title: '', nodes: [], edges: [] };
assert.equal((await call(generate, logic)).status, 422);
geminiAnswer = { ...chart, edges: [] };
assert.equal((await call(generate, logic)).status, 502);
geminiAnswer = chart;
geminiStatus = 429;
assert.equal((await call(generate, logic)).status, 429);
geminiStatus = 200;

for (const [output, hasAlgorithm, hasChart] of [['flowchart', false, true], ['algorithm', true, false], ['both', true, true]]) {
  const { status, data } = await call(generate, { ...logic, output });
  assert.equal(status, 200);
  assert.equal(Boolean(data.algorithm), hasAlgorithm);
  assert.equal(Boolean(data.flowchart), hasChart);
}
assert.equal((await call(generate, { ...logic, output: 'video' })).status, 400);

for (const format of ['mermaid', 'json', 'dot', 'text']) {
  assert.equal((await call(exporter, { format, flowchart: chart }, 'fk_guest')).status, 200);
}
assert.equal((await call(exporter, { format: 'exe', flowchart: chart })).status, 400);
assert.equal((await call(exporter, { flowchart: { nodes: [] } })).status, 400);

for (const url of ['http://example.com', 'https://127.0.0.1/x', 'https://10.0.0.1', 'https://169.254.169.254', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/']) {
  await assert.rejects(checkWebhookUrl(url), { status: 400 }, url);
}
assert.equal((await call(testHook, { webhook_url: 'https://127.0.0.1' })).status, 400);

const payload = JSON.stringify({ id: '1', event: 'webhook.test' });
const time = String(Math.floor(Date.now() / 1000));
const signed = { 'X-Webhook-Timestamp': time, 'X-Webhook-Signature': sign(time, payload, 'test-secret') };
assert.equal((await call(receiver, payload, null, { headers: signed })).status, 200);
assert.equal((await call(receiver, payload + ' ', null, { headers: signed })).status, 401);

// Webhook delivery, using a public IP address and a fake network.
const geminiFetch = globalThis.fetch;
const sent = [];
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith('https://8.8.8.8')) return geminiFetch(url, options);
  const response = await receiver.fetch(new Request(url, { method: 'POST', headers: options.headers, body: options.body }));
  sent.push(JSON.parse(options.body).event);
  return response;
};
const hooked = await call(generate, { ...logic, webhook_url: 'https://8.8.8.8/hook' });
assert.equal(hooked.data.webhook.delivered, true);
assert.equal((await call(testHook, { webhook_url: 'https://8.8.8.8/hook' })).status, 200);
assert.deepEqual(sent, ['flowchart.generated', 'webhook.test']);

// Website route: no key, same site only, limited per minute.
const fromSite = { headers: { Origin: 'http://x', Host: 'x' } };
assert.equal((await call(website, logic, null)).status, 403);
assert.equal((await call(website, logic, null, { headers: { Origin: 'https://other.example', Host: 'x' } })).status, 403);
for (let i = 0; i < 5; i++) assert.equal((await call(website, logic, null, fromSite)).status, 200);
assert.equal((await call(website, logic, null, fromSite)).status, 429);

assert.ok(toMermaid(validateFlowchart(chart)).includes('#34;Even#34;'));
console.log('All tests passed.');
