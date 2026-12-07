import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { getDb, hashApiKey } from '../db/database.js';
import { AppError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'epce_session';

export function createSessionToken() {
  const payload = Buffer.from(
    JSON.stringify({
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function generateApiKeyRecord(name) {
  const db = getDb();
  const rawKey = `epce_live_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = hashApiKey(rawKey);
  const id = `key_${crypto.randomUUID().slice(0, 12)}`;
  const keyPrefix = `${rawKey.slice(0, 16)}...`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO api_keys (id, name, key_prefix, key_hash, revoked, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`
  ).run(id, name, keyPrefix, keyHash, createdAt);

  return {
    id,
    name,
    keyPrefix,
    apiKey: rawKey,
    createdAt,
  };
}

export function listApiKeyRecords() {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, name, key_prefix as keyPrefix, revoked, created_at as createdAt, last_used_at as lastUsedAt
       FROM api_keys
       ORDER BY created_at DESC`
    )
    .all()
    .map((k) => ({ ...k, revoked: Boolean(k.revoked) }));
}

export function revokeApiKeyRecord(id) {
  const db = getDb();
  const res = db.prepare('UPDATE api_keys SET revoked = 1 WHERE id = ?').run(id);
  return res.changes > 0;
}

export function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization;

  // If Authorization header is present, strictly validate Bearer API key
  if (authHeader !== undefined) {
    if (!authHeader.startsWith('Bearer ')) {
      return next(
        new AppError(
          401,
          'INVALID_AUTH_HEADER',
          'Authorization header must follow the format: Authorization: Bearer YOUR_API_KEY'
        )
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(
        new AppError(401, 'MISSING_API_KEY', 'API key missing after Bearer prefix.')
      );
    }

    const db = getDb();
    const keyHash = hashApiKey(token);
    const keyRecord = db
      .prepare('SELECT id, revoked FROM api_keys WHERE key_hash = ?')
      .get(keyHash);

    if (!keyRecord || keyRecord.revoked) {
      return next(
        new AppError(401, 'INVALID_API_KEY', 'The provided API key is invalid or revoked.')
      );
    }

    db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      keyRecord.id
    );

    req.auth = { type: 'api_key', keyId: keyRecord.id };
    return next();
  }

  // Otherwise allow verified first-party web session (HttpOnly cookie or X-Session-Token for cross-origin SPA)
  const sessionToken =
    req.cookies?.[SESSION_COOKIE_NAME] || req.headers['x-session-token'];
  if (sessionToken && verifySessionToken(String(sessionToken))) {
    req.auth = { type: 'web_session' };
    return next();
  }

  return next(
    new AppError(
      401,
      'UNAUTHORIZED',
      'Authentication required. Provide an Authorization: Bearer YOUR_API_KEY header.'
    )
  );
}

export function requireWebSession(req, _res, next) {
  if (req.auth?.type === 'api_key') {
    return next(
      new AppError(403, 'KEYS_REQUIRE_WEB_SESSION', 'API key management requires a web session.')
    );
  }
  return next();
}
