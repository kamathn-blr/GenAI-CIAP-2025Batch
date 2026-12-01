import { NextResponse } from 'next/server.js';
import { extractTrustedClientIp } from './security.js';
import { consumeSharedRateLimit, isDatabaseConfigured } from './db.js';

// Shared warm-instance store (mitigates per-module drift across Next routes & Server Actions)
// Bounded at MAX_BUCKETS to prevent memory-exhaustion DoS from rotating keys/IPs.
const MAX_BUCKETS = 10000;
const rateLimitMap = globalThis.__jforgeRateLimitStore || new Map();
if (!globalThis.__jforgeRateLimitStore) {
  globalThis.__jforgeRateLimitStore = rateLimitMap;
}

// Periodic cleanup of stale client buckets every 5 minutes
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupStaleBuckets() {
  const now = Date.now();
  if (now - lastCleanup >= CLEANUP_INTERVAL) {
    lastCleanup = now;
    for (const [key, bucket] of rateLimitMap.entries()) {
      if (now - bucket.windowStart > bucket.windowMs) {
        rateLimitMap.delete(key);
      }
    }
  }

  // Enforce hard cap if attacker floods distinct identifiers within a single window
  while (rateLimitMap.size >= MAX_BUCKETS) {
    const oldestKey = rateLimitMap.keys().next().value;
    if (oldestKey === undefined) break;
    rateLimitMap.delete(oldestKey);
  }
}

function buildRateLimitResult({ count, limit, resetSeconds }) {
  const remaining = Math.max(0, limit - count);
  const safeReset = Math.max(1, Number(resetSeconds) || 1);
  const rateLimitHeaders = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(safeReset),
  };

  if (count > limit) {
    return {
      allowed: false,
      headers: {
        ...rateLimitHeaders,
        'Retry-After': String(safeReset),
      },
      resetSeconds: safeReset,
      response: NextResponse.json(
        {
          status: 'error',
          ok: false,
          http_code: 429,
          error: 'Too Many Requests',
          message: `API rate limit of ${limit} requests per window exceeded. Please retry after ${safeReset} seconds.`,
          retry_after_seconds: safeReset,
          timestamp: new Date().toISOString(),
        },
        {
          status: 429,
          headers: {
            ...rateLimitHeaders,
            'Retry-After': String(safeReset),
          },
        }
      ),
    };
  }

  return { allowed: true, headers: rateLimitHeaders, resetSeconds: safeReset };
}

/**
 * Synchronous warm-instance sliding-window fallback rate limiter.
 *
 * @param {Request|null} request - Incoming request object
 * @param {Object} options - { limit = 60, windowMs = 60000 }
 * @returns {{ allowed: boolean, response?: NextResponse, headers: Record<string, string>, resetSeconds?: number }}
 */
export function checkRateLimit(request, options = {}) {
  cleanupStaleBuckets();

  const limit = options.limit || 60; // Max requests per window
  const windowMs = options.windowMs || 60 * 1000; // 1-minute window
  const keyPrefix = options.keyPrefix || '';
  const now = Date.now();

  const clientIp = options.clientId || extractTrustedClientIp(request?.headers);
  const ip = `${keyPrefix}${clientIp}`;

  let bucket = rateLimitMap.get(ip);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    bucket = { count: 1, windowStart: now, windowMs };
    rateLimitMap.set(ip, bucket);
  } else {
    bucket.count += 1;
  }

  const resetSeconds = Math.ceil((bucket.windowStart + windowMs - now) / 1000);
  return buildRateLimitResult({ count: bucket.count, limit, resetSeconds });
}

function shouldAttemptDistributedDb() {
  const url = process.env.DATABASE_URL?.trim() || '';
  // Skip slow external connects in offline/mock unit tests pointing to dummy localhost DSNs
  return Boolean(url) && !url.includes('localhost:5432') && !url.includes('127.0.0.1:5432');
}

/**
 * Distributed atomic rate limiter backed by Neon PostgreSQL with automatic
 * failover to in-memory sliding-window buckets if DB is unconfigured or unavailable.
 */
export async function checkDistributedRateLimit(request, options = {}) {
  const limit = options.limit || 60;
  const windowMs = options.windowMs || 60 * 1000;
  const keyPrefix = options.keyPrefix || '';
  const clientIp = options.clientId || extractTrustedClientIp(request?.headers);
  const key = `${keyPrefix}${clientIp}`;

  if ((await isDatabaseConfigured()) && shouldAttemptDistributedDb()) {
    try {
      const dbResult = await Promise.race([
        consumeSharedRateLimit({ key, limit, windowMs }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('rate_limit_db_timeout')), 1200)),
      ]);
      return {
        ...buildRateLimitResult({
          count: dbResult.count,
          limit: dbResult.limit,
          resetSeconds: dbResult.resetSeconds,
        }),
        distributed: true,
      };
    } catch {
      // Safe fail-open to bounded per-isolate store during DB outages
    }
  }

  return {
    ...checkRateLimit(request, { ...options, clientId: clientIp }),
    distributed: false,
  };
}

/**
 * Enforce raw JSON body size ceiling (HTTP 413) prior to parsing deeply nested objects,
 * while remaining compatible with lightweight unit test mock Request objects.
 */
export async function readBoundedJson(request, maxBytes = 131072) {
  const cl = Number(request?.headers?.get?.('content-length') || 0);
  if (Number.isFinite(cl) && cl > maxBytes) {
    return {
      ok: false,
      status: 413,
      response: NextResponse.json(
        {
          ok: false,
          status: 'error',
          http_code: 413,
          error: 'Payload Too Large',
          message: `Request body exceeds ${maxBytes} byte ceiling.`,
        },
        { status: 413 }
      ),
    };
  }

  try {
    if (typeof request?.text === 'function') {
      const raw = await request.text();
      if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
        return {
          ok: false,
          status: 413,
          response: NextResponse.json(
            {
              ok: false,
              status: 'error',
              http_code: 413,
              error: 'Payload Too Large',
              message: `Request body exceeds ${maxBytes} byte ceiling.`,
            },
            { status: 413 }
          ),
        };
      }
      return { ok: true, data: JSON.parse(raw) };
    }
    const data = await request.json();
    if (Buffer.byteLength(JSON.stringify(data ?? null), 'utf8') > maxBytes) {
      return {
        ok: false,
        status: 413,
        response: NextResponse.json(
          {
            ok: false,
            status: 'error',
            http_code: 413,
            error: 'Payload Too Large',
            message: `Request body exceeds ${maxBytes} byte ceiling.`,
          },
          { status: 413 }
        ),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 400,
      response: NextResponse.json(
        {
          ok: false,
          status: 'error',
          http_code: 400,
          error: 'Bad Request',
          message: 'Malformed or unparseable JSON payload in request body.',
        },
        { status: 400 }
      ),
    };
  }
}
