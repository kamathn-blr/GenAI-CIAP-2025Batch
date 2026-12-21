/**
 * In-memory rate limiter using sliding timestamp log.
 * Suitable for Vercel serverless function instances.
 */

const hitLogs = new Map();

// Periodic cleanup every 5 minutes to prevent memory leak
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;

  for (const [key, timestamps] of hitLogs.entries()) {
    const valid = timestamps.filter((t) => now - t < 60 * 1000);
    if (valid.length === 0) {
      hitLogs.delete(key);
    } else {
      hitLogs.set(key, valid);
    }
  }
}

/**
 * Check if a client key/ip has exceeded max requests in windowMs.
 * 
 * @param {string} identifier - e.g. "ip:1.2.3.4" or "key:api-key-hash"
 * @param {number} limit - maximum hits allowed in the window
 * @param {number} windowMs - window size in milliseconds (default 60,000 = 1 min)
 * @returns {{ allowed: boolean, remaining: number, resetSeconds: number }}
 */
function checkRateLimit(identifier, limit = 10, windowMs = 60 * 1000) {
  cleanup();

  const now = Date.now();
  const timestamps = (hitLogs.get(identifier) || []).filter((t) => now - t < windowMs);

  if (timestamps.length >= limit) {
    const oldest = timestamps[0];
    const resetMs = Math.max(0, windowMs - (now - oldest));
    const resetSeconds = Math.ceil(resetMs / 1000) || 1;
    return {
      allowed: false,
      remaining: 0,
      resetSeconds,
    };
  }

  timestamps.push(now);
  hitLogs.set(identifier, timestamps);

  const resetMs = Math.max(0, windowMs - (now - timestamps[0]));
  const resetSeconds = Math.ceil(resetMs / 1000) || 1;

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetSeconds,
  };
}

/**
 * Extract client IP from standard proxy headers
 */
function getClientIp(req) {
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (typeof xForwardedFor === 'string') {
    const firstIp = xForwardedFor.split(',')[0].trim();
    if (firstIp) return firstIp;
  }
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || '127.0.0.1';
}

module.exports = {
  checkRateLimit,
  getClientIp,
};
