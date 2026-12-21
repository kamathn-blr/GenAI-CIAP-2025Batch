// API-key authentication, scopes and rate limiting.
// Keys look like: apk_live_<random>. Only a SHA-256 hash is stored; the raw key
// is shown exactly once at creation.
const crypto = require('crypto');
const store = require('./store');

const SCOPES = ['docs', 'tests', 'webhooks'];
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const safeEqual = (a, b) => {
  const A = Buffer.from(String(a)); const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};

async function createKey({ name, scopes }) {
  const raw = 'apk_live_' + crypto.randomBytes(24).toString('base64url');
  const hash = sha256(raw);
  const rec = {
    id: 'key_' + crypto.randomBytes(6).toString('hex'),
    name: name || 'unnamed',
    scopes: scopes && scopes.length ? scopes : SCOPES,
    hash,
    createdAt: new Date().toISOString(),
    revoked: false,
  };
  await store.set(`apikey:${hash}`, rec);
  await store.set(`keyid:${rec.id}`, hash);
  await store.sadd('apikeys', rec.id);
  return { rawKey: raw, record: rec };
}

const publicRec = ({ hash, ...rest }) => rest;

async function listKeys() {
  const ids = await store.smembers('apikeys');
  const out = [];
  for (const id of ids) {
    const h = await store.get(`keyid:${id}`);
    const rec = h && (await store.get(`apikey:${h}`));
    if (rec) out.push(publicRec(rec));
  }
  return out;
}

async function revokeKey(id) {
  const h = await store.get(`keyid:${id}`);
  const rec = h && (await store.get(`apikey:${h}`));
  if (!rec) return false;
  rec.revoked = true;
  await store.set(`apikey:${h}`, rec);
  return true;
}

function err(res, status, code, message, extra = {}) {
  return res.status(status).json({ success: false, error: { code, message, ...extra } });
}

// Admin gate for key management
function requireAdmin(req, res, next) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return err(res, 503, 'admin_not_configured', 'ADMIN_SECRET is not set on the server');
  const given = req.get('x-admin-secret');
  if (!given || !safeEqual(given, secret)) return err(res, 401, 'unauthorized', 'Missing or invalid x-admin-secret header');
  next();
}

// Client gate: x-api-key (or Authorization: Bearer) + scope + rate limit
function requireKey(scope) {
  return async (req, res, next) => {
    try {
      const bearer = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const raw = req.get('x-api-key') || bearer;
      if (!raw) return err(res, 401, 'unauthorized', 'Missing API key. Send it in the x-api-key header.');
      const hash = sha256(raw);
      const rec = await store.get(`apikey:${hash}`);
      if (!rec || rec.revoked) return err(res, 401, 'invalid_api_key', 'API key is invalid or revoked');
      if (scope && !rec.scopes.includes(scope)) return err(res, 403, 'insufficient_scope', `This key lacks the '${scope}' scope`);

      const limit = Number(process.env.RATE_LIMIT_PER_MIN) || 30;
      const win = Math.floor(Date.now() / 60000);
      const count = await store.incrWindow(`rl:${rec.id}:${win}`, 70);
      res.set('X-RateLimit-Limit', String(limit));
      res.set('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
      if (count > limit) {
        res.set('Retry-After', String(60 - (Math.floor(Date.now() / 1000) % 60)));
        return err(res, 429, 'rate_limited', `Rate limit of ${limit}/min exceeded`);
      }
      req.apiKey = rec;
      next();
    } catch (e) { next(e); }
  };
}

module.exports = { SCOPES, createKey, listKeys, revokeKey, requireAdmin, requireKey, err };
