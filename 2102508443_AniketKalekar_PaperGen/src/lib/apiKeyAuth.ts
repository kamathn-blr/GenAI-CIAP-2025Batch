import "server-only";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

// In-memory sliding window store: keyId -> array of request timestamps (ms)
const rateLimitStore = new Map<string, number[]>();

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function createRawApiKey(): {
  rawKey: string;
  keyHash: string;
  keyPrefix: string;
} {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `pgk_live_${randomPart}`;
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: rawKey.slice(0, 16),
  };
}

function checkRateLimit(keyId: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitStore.get(keyId) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    rateLimitStore.set(keyId, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitStore.set(keyId, timestamps);
  return { allowed: true };
}

export type ApiKeyAuthResult =
  | { ok: true; apiKey: { id: string; name: string } }
  | { ok: false; response: NextResponse };

/**
 * Validates the `x-api-key` header against `pg_api_keys`, enforces 30 req/min
 * rate limiting, and updates `last_used_at`.
 */
export async function authenticateApiKey(
  request: Request
): Promise<ApiKeyAuthResult> {
  const rawKey = request.headers.get("x-api-key")?.trim();

  if (!rawKey || !rawKey.startsWith("pgk_live_")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Missing or invalid API key." },
        { status: 401 }
      ),
    };
  }

  const keyHash = hashApiKey(rawKey);
  const supabase = getSupabaseServerClient();

  const { data, error } = await supabase
    .from("pg_api_keys")
    .select("id, name, is_active")
    .eq("key_hash", keyHash)
    .single();

  if (error || !data) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid API key." },
        { status: 401 }
      ),
    };
  }

  if (!data.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "API key has been revoked." },
        { status: 403 }
      ),
    };
  }

  const rate = checkRateLimit(data.id);
  if (!rate.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Rate limit exceeded (${RATE_LIMIT_MAX_REQUESTS} requests/minute).`,
        },
        {
          status: 429,
          headers: rate.retryAfterSec
            ? { "Retry-After": String(rate.retryAfterSec) }
            : undefined,
        }
      ),
    };
  }

  await supabase
    .from("pg_api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);

  return {
    ok: true,
    apiKey: { id: data.id, name: data.name },
  };
}
