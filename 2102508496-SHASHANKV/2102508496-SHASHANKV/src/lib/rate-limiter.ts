interface RateLimitRecord {
  timestamps: number[];
}

const ipRecords = new Map<string, RateLimitRecord>();

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS = 15; // 15 requests per 10 minutes

/**
 * Checks in-memory sliding window rate limit for a client IP.
 */
export function checkDemoRateLimit(ip: string): {
  allowed: boolean;
  remaining: number;
  resetInMs: number;
} {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;

  let record = ipRecords.get(ip);
  if (!record) {
    record = { timestamps: [] };
    ipRecords.set(ip, record);
  }

  // Filter out timestamps older than current window
  record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

  if (record.timestamps.length >= MAX_REQUESTS) {
    const oldest = record.timestamps[0] || now;
    const resetInMs = Math.max(0, oldest + WINDOW_MS - now);
    return { allowed: false, remaining: 0, resetInMs };
  }

  record.timestamps.push(now);
  const remaining = MAX_REQUESTS - record.timestamps.length;
  return { allowed: true, remaining, resetInMs: WINDOW_MS };
}

/**
 * Extracts client IP safely from request headers.
 */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") || "127.0.0.1";
}
