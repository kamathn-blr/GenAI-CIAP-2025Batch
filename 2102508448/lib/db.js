import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';
import { readConfiguredSecret } from './env.js';

// ---------------------------------------------------------------------------
// Neon Serverless Postgres connection (uses DATABASE_URL env var)
// ---------------------------------------------------------------------------

let _sql = null;
let _sqlUrl = '';
let _schemaReady = false;
let _schemaPromise = null;
const ALLOWED_ROLES = new Set(['student', 'faculty', 'developer', 'researcher']);

function sql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL is not configured. Connect a Neon Postgres database in Vercel Storage.');
  }
  if (!_sql || _sqlUrl !== url) {
    _sql = neon(url);
    _sqlUrl = url;
    _schemaReady = false;
    _schemaPromise = null;
  }
  return _sql;
}

// ---------------------------------------------------------------------------
// Schema bootstrap — idempotent, runs once per cold-start
// ---------------------------------------------------------------------------

async function runSchemaDdl() {
  const statements = [
    () => sql()`
      CREATE TABLE IF NOT EXISTS jforge_users (
        id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
        email         TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name          TEXT NOT NULL DEFAULT '',
        organization  TEXT NOT NULL DEFAULT '',
        role          TEXT NOT NULL DEFAULT 'student',
        provider      TEXT NOT NULL DEFAULT 'email',
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `,
    () => sql()`
      CREATE TABLE IF NOT EXISTS jforge_history (
        id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
        user_id         TEXT NOT NULL,
        label           TEXT NOT NULL DEFAULT '',
        python_code     TEXT NOT NULL,
        java_code       TEXT NOT NULL,
        java_version    TEXT NOT NULL DEFAULT 'Java 17 LTS',
        verified_status TEXT DEFAULT NULL,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `,
    () => sql()`ALTER TABLE jforge_history ADD COLUMN IF NOT EXISTS verified_status TEXT DEFAULT NULL`,
    () => sql()`
      CREATE TABLE IF NOT EXISTS jforge_password_resets (
        id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
        email         TEXT NOT NULL,
        code_hash     TEXT NOT NULL,
        attempts      INTEGER NOT NULL DEFAULT 0,
        expires_at    TIMESTAMPTZ NOT NULL,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `,
    () => sql()`ALTER TABLE jforge_password_resets ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0`,
    () => sql()`
      CREATE TABLE IF NOT EXISTS jforge_rate_limits (
        bucket_key    TEXT PRIMARY KEY,
        count         INTEGER NOT NULL,
        window_start  BIGINT NOT NULL,
        expires_at    TIMESTAMPTZ NOT NULL
      )
    `,
    () => sql()`CREATE INDEX IF NOT EXISTS idx_jforge_rate_limits_expires ON jforge_rate_limits (expires_at)`,
    () => sql()`
      CREATE TABLE IF NOT EXISTS jforge_webhook_replays (
        delivery_id    TEXT PRIMARY KEY,
        signature_hash TEXT NOT NULL,
        expires_at     TIMESTAMPTZ NOT NULL,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `,
    () => sql()`CREATE INDEX IF NOT EXISTS idx_jforge_webhook_replays_expires ON jforge_webhook_replays (expires_at)`,
  ];

  for (const run of statements) {
    try {
      await run();
    } catch (err) {
      // Concurrent cold-start DDL across serverless instances can race on pg_type
      if (err?.code !== '23505' && err?.code !== '42P07') {
        throw err;
      }
    }
  }
}

export async function ensureSchema() {
  if (_schemaReady) return;
  if (!_schemaPromise) {
    _schemaPromise = runSchemaDdl()
      .then(() => {
        _schemaReady = true;
      })
      .catch((err) => {
        _schemaPromise = null;
        throw err;
      });
  }
  await _schemaPromise;
}

// ---------------------------------------------------------------------------
// Password hashing — pure Node.js crypto (no native addons)
// Uses PBKDF2 with 120 000 iterations, SHA-512, 32-byte salt, 64-byte key.
// ---------------------------------------------------------------------------

const PBKDF2_ITERATIONS = 120_000;
const PBKDF2_KEYLEN = 64;
const PBKDF2_DIGEST = 'sha512';
const SALT_BYTES = 32;

export function hashPassword(plaintext) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(SALT_BYTES);
    crypto.pbkdf2(plaintext, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST, (err, derivedKey) => {
      if (err) return reject(err);
      // Format: iterations.digest.salt_hex.key_hex
      resolve(`${PBKDF2_ITERATIONS}.${PBKDF2_DIGEST}.${salt.toString('hex')}.${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(plaintext, stored) {
  return new Promise((resolve, reject) => {
    const parts = stored.split('.');
    if (parts.length !== 4) return resolve(false);
    const [iterStr, digest, saltHex, keyHex] = parts;
    const iterations = parseInt(iterStr, 10);
    if (!iterations || iterations < 1000) return resolve(false);
    const salt = Buffer.from(saltHex, 'hex');
    const storedKey = Buffer.from(keyHex, 'hex');
    crypto.pbkdf2(plaintext, salt, iterations, storedKey.length, digest, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(crypto.timingSafeEqual(derivedKey, storedKey));
    });
  });
}

// ---------------------------------------------------------------------------
// User CRUD
// ---------------------------------------------------------------------------

export async function createUser({ email, password, name, organization, role }) {
  await ensureSchema();
  const passwordHash = await hashPassword(password);
  const normalizedEmail = email.trim().toLowerCase();
  const cleanRole = ALLOWED_ROLES.has(String(role || '').trim().toLowerCase())
    ? String(role).trim().toLowerCase()
    : 'student';

  // Check if email already exists
  const existing = await sql()`
    SELECT id FROM jforge_users WHERE email = ${normalizedEmail} LIMIT 1
  `;
  if (existing.length > 0) {
    return { ok: false, error: 'An account with this email already exists. Please sign in instead.' };
  }

  try {
    const rows = await sql()`
      INSERT INTO jforge_users (email, password_hash, name, organization, role)
      VALUES (${normalizedEmail}, ${passwordHash}, ${(name || '').trim()}, ${(organization || '').trim()}, ${cleanRole})
      RETURNING id, email, name, organization, role, provider, created_at
    `;
    return { ok: true, user: rows[0] };
  } catch (err) {
    if (err?.code === '23505') {
      return { ok: false, error: 'An account with this email already exists. Please sign in instead.' };
    }
    throw err;
  }
}

export async function authenticateUser({ email, password }) {
  await ensureSchema();
  const normalizedEmail = email.trim().toLowerCase();

  const rows = await sql()`
    SELECT id, email, password_hash, name, organization, role, provider
    FROM jforge_users
    WHERE email = ${normalizedEmail}
    LIMIT 1
  `;
  if (rows.length === 0) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  const user = rows[0];
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      organization: user.organization,
      role: user.role,
      provider: user.provider,
    },
  };
}

export async function getUserById(id) {
  await ensureSchema();
  const rows = await sql()`
    SELECT id, email, name, organization, role, provider, created_at
    FROM jforge_users
    WHERE id = ${id}
    LIMIT 1
  `;
  return rows.length > 0 ? rows[0] : null;
}

export async function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export async function listUserHistory(userId, limit = 10) {
  await ensureSchema();
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 10));
  return sql()`
    SELECT id, label, python_code, java_code, java_version, verified_status, created_at
    FROM jforge_history
    WHERE user_id = ${String(userId)}
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `;
}

export async function saveUserHistory({
  userId,
  label,
  pythonCode,
  javaCode,
  javaVersion = 'Java 17 LTS',
  verifiedStatus = null,
}) {
  await ensureSchema();
  const cleanStatus = typeof verifiedStatus === 'string' && verifiedStatus.trim() ? verifiedStatus.trim().slice(0, 40) : null;
  const rows = await sql()`
    INSERT INTO jforge_history (user_id, label, python_code, java_code, java_version, verified_status)
    VALUES (${String(userId)}, ${String(label || 'Python Snippet').slice(0, 80)}, ${pythonCode}, ${javaCode}, ${javaVersion}, ${cleanStatus})
    RETURNING id, label, python_code, java_code, java_version, verified_status, created_at
  `;
  return rows[0];
}

export async function renameUserHistory({ id, userId, label }) {
  await ensureSchema();
  const safeLabel = String(label || '').trim().slice(0, 80);
  if (!safeLabel) return null;
  const rows = await sql()`
    UPDATE jforge_history
    SET label = ${safeLabel}
    WHERE id = ${String(id)} AND user_id = ${String(userId)}
    RETURNING id, label
  `;
  return rows[0] || null;
}

export async function deleteUserHistory({ id, userId }) {
  await ensureSchema();
  const rows = await sql()`
    DELETE FROM jforge_history
    WHERE id = ${String(id)} AND user_id = ${String(userId)}
    RETURNING id
  `;
  return rows.length > 0;
}

function getPasswordResetSecret() {
  return readConfiguredSecret('AUTH_SECRET', { minLength: 32 });
}

export function isPasswordResetConfigured() {
  return Boolean(getPasswordResetSecret());
}

function hashResetCode(normalizedEmail, code) {
  const secret = getPasswordResetSecret();
  if (!secret) {
    throw new Error('AUTH_SECRET is not configured for password reset.');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(`${String(normalizedEmail).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

export async function createPasswordResetCode(email) {
  await ensureSchema();
  const normalized = email.trim().toLowerCase();
  const users = await sql()`SELECT id FROM jforge_users WHERE email = ${normalized} LIMIT 1`;
  if (users.length === 0) {
    return { found: false };
  }
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashResetCode(normalized, code);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await sql()`DELETE FROM jforge_password_resets WHERE email = ${normalized} OR expires_at < now()`;
  await sql()`
    INSERT INTO jforge_password_resets (email, code_hash, attempts, expires_at)
    VALUES (${normalized}, ${codeHash}, 0, ${expiresAt})
  `;
  return { found: true, code };
}

export async function resetPasswordWithCode(email, code, newPassword) {
  await ensureSchema();
  const normalized = email.trim().toLowerCase();
  const codeHash = hashResetCode(normalized, code);

  // Atomically increment attempt count first so distributed brute-force locks out after 5 tries
  const activeRows = await sql()`
    UPDATE jforge_password_resets
    SET attempts = attempts + 1
    WHERE id = (
      SELECT id FROM jforge_password_resets
      WHERE email = ${normalized} AND expires_at > now()
      ORDER BY created_at DESC
      LIMIT 1
    )
    RETURNING id, code_hash, attempts
  `;

  if (activeRows.length === 0) {
    return { ok: false, error: 'Invalid or expired reset code.' };
  }

  const latest = activeRows[0];
  if (latest.attempts > 5) {
    await sql()`DELETE FROM jforge_password_resets WHERE id = ${latest.id}`;
    return { ok: false, error: 'Reset code expired after too many incorrect attempts. Request a new code.' };
  }

  const expectedBuf = Buffer.from(latest.code_hash, 'utf8');
  const providedBuf = Buffer.from(codeHash, 'utf8');
  const match = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!match) {
    if (latest.attempts >= 5) {
      await sql()`DELETE FROM jforge_password_resets WHERE id = ${latest.id}`;
    }
    return { ok: false, error: 'Invalid or expired reset code.' };
  }

  // Atomic single-use claim prevents concurrent double redemption
  const claimed = await sql()`
    DELETE FROM jforge_password_resets
    WHERE id = ${latest.id} AND email = ${normalized} AND code_hash = ${codeHash} AND expires_at > now()
    RETURNING id
  `;
  if (claimed.length === 0) {
    return { ok: false, error: 'Invalid or expired reset code.' };
  }

  const passwordHash = await hashPassword(newPassword);
  await sql()`
    UPDATE jforge_users
    SET password_hash = ${passwordHash}, updated_at = now()
    WHERE email = ${normalized}
  `;
  await sql()`DELETE FROM jforge_password_resets WHERE email = ${normalized}`;
  return { ok: true };
}

/**
 * Atomic single-statement distributed rate limit counter backed by Neon PostgreSQL.
 * Uses primary-key conflict row locking so concurrent Vercel serverless invocations cannot race.
 */
export async function consumeSharedRateLimit({ key, limit, windowMs, nowMs = Date.now() }) {
  await ensureSchema();
  const safeKey = String(key || '').slice(0, 220);
  const safeWindow = Math.max(1000, Number(windowMs) || 60000);
  const safeLimit = Math.max(1, Number(limit) || 60);
  const expiresAtIso = new Date(nowMs + safeWindow + 60000).toISOString();

  const rows = await sql()`
    INSERT INTO jforge_rate_limits (bucket_key, count, window_start, expires_at)
    VALUES (${safeKey}, 1, ${nowMs}, ${expiresAtIso})
    ON CONFLICT (bucket_key) DO UPDATE SET
      count = CASE
        WHEN jforge_rate_limits.window_start + ${safeWindow} <= ${nowMs} THEN 1
        ELSE jforge_rate_limits.count + 1
      END,
      window_start = CASE
        WHEN jforge_rate_limits.window_start + ${safeWindow} <= ${nowMs} THEN ${nowMs}
        ELSE jforge_rate_limits.window_start
      END,
      expires_at = CASE
        WHEN jforge_rate_limits.window_start + ${safeWindow} <= ${nowMs} THEN ${expiresAtIso}
        ELSE jforge_rate_limits.expires_at
      END
    RETURNING count, window_start
  `;

  // Probabilistic bounded cleanup of expired buckets (~5% of calls)
  if (Math.random() < 0.05) {
    void sql()`
      DELETE FROM jforge_rate_limits
      WHERE ctid IN (
        SELECT ctid FROM jforge_rate_limits WHERE expires_at < now() LIMIT 200
      )
    `.catch(() => {});
  }

  const row = rows[0] || { count: 1, window_start: nowMs };
  const count = Number(row.count) || 1;
  const windowStart = Number(row.window_start) || nowMs;
  const remaining = Math.max(0, safeLimit - count);
  const resetSeconds = Math.max(1, Math.ceil((windowStart + safeWindow - nowMs) / 1000));

  return {
    allowed: count <= safeLimit,
    count,
    limit: safeLimit,
    remaining,
    resetSeconds,
  };
}

/**
 * Atomically claim a signed webhook delivery across all serverless instances.
 * PostgreSQL's primary-key conflict handling serializes concurrent claims so
 * exactly one valid request can succeed for a delivery ID.
 */
export async function claimWebhookReplay({ deliveryId, signatureHash, expiresAtSeconds }) {
  await ensureSchema();
  const safeDeliveryId = String(deliveryId || '').trim().slice(0, 200);
  const safeSignatureHash = String(signatureHash || '').trim().toLowerCase();
  const expiresAt = new Date(Number(expiresAtSeconds) * 1000);

  if (!safeDeliveryId || !/^[a-f0-9]{64}$/.test(safeSignatureHash) || Number.isNaN(expiresAt.getTime())) {
    throw new Error('Invalid webhook replay claim.');
  }

  const rows = await sql()`
    WITH expired_delivery AS (
      DELETE FROM jforge_webhook_replays
      WHERE delivery_id = ${safeDeliveryId} AND expires_at <= now()
    ), expired_cleanup AS (
      DELETE FROM jforge_webhook_replays
      WHERE ctid IN (
        SELECT ctid FROM jforge_webhook_replays
        WHERE expires_at <= now() AND delivery_id <> ${safeDeliveryId}
        LIMIT 200
      )
    )
    INSERT INTO jforge_webhook_replays (delivery_id, signature_hash, expires_at)
    VALUES (${safeDeliveryId}, ${safeSignatureHash}, ${expiresAt.toISOString()})
    ON CONFLICT (delivery_id) DO NOTHING
    RETURNING delivery_id
  `;

  return { claimed: rows.length === 1 };
}

/**
 * Permanently remove a user account along with its history and password-reset codes.
 */
export async function deleteUserAccount(userId) {
  await ensureSchema();
  const uid = String(userId || '').trim();
  if (!uid) return { deleted: false };
  const rows = await sql()`SELECT id, email FROM jforge_users WHERE id = ${uid} LIMIT 1`;
  const email = rows[0]?.email;
  await sql()`DELETE FROM jforge_history WHERE user_id = ${uid}`;
  if (email) {
    await sql()`DELETE FROM jforge_password_resets WHERE email = ${email}`;
  }
  const delRows = await sql()`DELETE FROM jforge_users WHERE id = ${uid} RETURNING id`;
  return { deleted: delRows.length > 0 };
}
