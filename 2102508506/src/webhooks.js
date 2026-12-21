// Webhook registration + signed delivery.
// Signature: X-Webhook-Signature: sha256=HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
// On Vercel, serverless functions are frozen once the response is sent, so
// dispatch() is awaited by the route (with a short timeout) instead of fire-and-forget.
const crypto = require('crypto');
const store = require('./store');
const { assertSafeUrl } = require('./security');

const EVENTS = ['docs.generated', 'tests.generated', 'tests.completed', 'spec.reviewed', 'webhook.ping'];

async function register(owner, { url, events }) {
  await assertSafeUrl(url);
  const evs = events && events.length ? events : EVENTS.filter((e) => e !== 'webhook.ping');
  const bad = evs.filter((e) => !EVENTS.includes(e));
  if (bad.length) throw Object.assign(new Error(`Unknown events: ${bad.join(', ')}`), { status: 422, code: 'invalid_events' });

  const rec = {
    id: 'wh_' + crypto.randomBytes(6).toString('hex'),
    owner: owner.id,
    url,
    events: evs,
    secret: 'whsec_' + crypto.randomBytes(24).toString('base64url'),
    createdAt: new Date().toISOString(),
    lastDelivery: null,
  };
  await store.set(`webhook:${rec.id}`, rec);
  await store.sadd(`webhooks:${owner.id}`, rec.id);
  return rec; // secret returned only here
}

const strip = ({ secret, ...r }) => r;

async function list(owner) {
  const ids = await store.smembers(`webhooks:${owner.id}`);
  const out = [];
  for (const id of ids) { const w = await store.get(`webhook:${id}`); if (w) out.push(strip(w)); }
  return out;
}

async function get(owner, id) {
  const w = await store.get(`webhook:${id}`);
  return w && w.owner === owner.id ? w : null;
}

async function remove(owner, id) {
  const w = await get(owner, id);
  if (!w) return false;
  await store.del(`webhook:${id}`);
  await store.srem(`webhooks:${owner.id}`, id);
  return true;
}

async function deliver(w, event, data) {
  const deliveryId = 'dlv_' + crypto.randomBytes(6).toString('hex');
  const ts = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({ id: deliveryId, event, createdAt: new Date().toISOString(), data });
  const sig = 'sha256=' + crypto.createHmac('sha256', w.secret).update(`${ts}.${body}`).digest('hex');
  const result = { deliveryId, event, at: new Date().toISOString(), status: null, ok: false };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    await assertSafeUrl(w.url);
    const r = await fetch(w.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'api-doc-test-assistant/1.0',
        'X-Webhook-Id': deliveryId,
        'X-Webhook-Event': event,
        'X-Webhook-Timestamp': ts,
        'X-Webhook-Signature': sig,
      },
      body,
      signal: ctrl.signal,
      redirect: 'manual',
    });
    result.status = r.status;
    result.ok = r.status >= 200 && r.status < 300;
  } catch (e) {
    result.error = e.name === 'AbortError' ? 'timeout' : e.message;
  } finally { clearTimeout(t); }
  w.lastDelivery = result;
  await store.set(`webhook:${w.id}`, w);
  return result;
}

async function dispatch(owner, event, data) {
  const ids = await store.smembers(`webhooks:${owner.id}`);
  const hooks = [];
  for (const id of ids) {
    const w = await store.get(`webhook:${id}`);
    if (w && w.events.includes(event)) hooks.push(w);
  }
  if (!hooks.length) return [];
  const settled = await Promise.allSettled(hooks.map((w) => deliver(w, event, data)));
  return settled.map((s) => (s.status === 'fulfilled' ? s.value : { ok: false, error: String(s.reason) }));
}

module.exports = { EVENTS, register, list, get, remove, deliver, dispatch };
