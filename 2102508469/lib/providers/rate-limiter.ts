import type { ProviderId } from "@/lib/types/product";
import { sanitizeError } from "@/lib/utils";

interface BucketState {
  timestamps: number[];
}

const buckets = new Map<string, BucketState>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  const state = buckets.get(key) ?? { timestamps: [] };
  state.timestamps = state.timestamps.filter((ts) => now - ts < windowMs);

  if (state.timestamps.length >= maxRequests) {
    const oldest = state.timestamps[0] ?? now;
    const retryAfterMs = Math.max(250, windowMs - (now - oldest));
    buckets.set(key, state);
    return { allowed: false, retryAfterMs };
  }

  state.timestamps.push(now);
  buckets.set(key, state);
  return { allowed: true, retryAfterMs: 0 };
}

export interface FetchRetryOptions {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  providerId: ProviderId;
}

export async function fetchWithTimeoutAndRetry(
  url: string,
  init: RequestInit,
  options: FetchRetryOptions
): Promise<{ response: Response; durationMs: number }> {
  const timeoutMs = options.timeoutMs ?? 8_000;
  const retries = options.retries ?? 1;
  const retryDelayMs = options.retryDelayMs ?? 600;
  const startedAt = Date.now();

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);

      if (
        (response.status === 429 || response.status >= 500) &&
        attempt < retries
      ) {
        await new Promise((r) => setTimeout(r, retryDelayMs * (attempt + 1)));
        continue;
      }

      return { response, durationMs: Date.now() - startedAt };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, retryDelayMs * (attempt + 1)));
        continue;
      }
    }
  }

  throw new Error(sanitizeError(lastError));
}
