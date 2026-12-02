const crypto = require('crypto');

const defaultLimit = Number(process.env.RATE_LIMIT_PER_MIN) > 0 ? Number(process.env.RATE_LIMIT_PER_MIN) : 10;
const clients = (process.env.APP_API_KEYS || '').split(',').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
  const parts = entry.split(':');
  if (parts.length === 1) return { name: 'default', key: parts[0], limit: defaultLimit };
  const limit = Number(parts[2]);
  return { name: parts[0], key: parts[1], limit: limit > 0 ? limit : defaultLimit };
});
// The browser proxy uses this server-only key as the normal "web-ui" client.
if (process.env.UI_CLIENT_KEY) clients.push({ name: 'web-ui', key: process.env.UI_CLIENT_KEY, limit: defaultLimit });
const windows = new Map();

function sameKey(a, b) {
  const hash = (value) => crypto.createHash('sha256').update(value).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}
function send(res, status, body) { res.status(status).json(body); }
function setHeaders(res, client, window, remaining) {
  res.setHeader('X-RateLimit-Limit', String(client.limit));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, remaining)));
  res.setHeader('X-RateLimit-Reset', String(Math.floor((window.windowStart + 60000) / 1000)));
  res.setHeader('X-Client-Name', client.name);
}

function authenticate(req, res, options = {}) {
  const key = req.headers['x-api-key'];
  let client = null;
  clients.forEach((candidate) => { if (typeof key === 'string' && sameKey(key, candidate.key)) client = candidate; });
  if (!client) {
    res.setHeader('WWW-Authenticate', 'ApiKey');
    send(res, 401, { error: 'Missing or invalid API key' });
    return null;
  }
  const now = Date.now();
  let window = windows.get(client.name);
  if (!window || now - window.windowStart >= 60000) window = { windowStart: now, count: 0 };
  // These in-memory counters are per serverless instance; use Vercel KV/Upstash for strict production limits.
  if (windows.size > 100) windows.forEach((value, name) => { if (now - value.windowStart > 120000) windows.delete(name); });
  if (options.rateLimit === false) { setHeaders(res, client, window, client.limit - window.count); return { name: client.name, limit: client.limit }; }
  if (window.count >= client.limit) {
    const retry = Math.max(1, Math.ceil((window.windowStart + 60000 - now) / 1000));
    setHeaders(res, client, window, 0);
    res.setHeader('Retry-After', String(retry));
    send(res, 429, { error: 'Rate limit exceeded', retry_after_seconds: retry });
    return null;
  }
  window.count += 1; windows.set(client.name, window);
  setHeaders(res, client, window, client.limit - window.count);
  return { name: client.name, limit: client.limit };
}

module.exports = { authenticate };
