import { createHmac } from "node:crypto";
import { supabaseAdmin } from "./supabase";

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 5000;

/** Reject URLs that point at private networks (stops a webhook being used to probe internal services). */
export async function assertSafeWebhookUrl(raw: string): Promise<void> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("Webhook URL is not a valid URL.");
  }
  const isDev = process.env.NODE_ENV !== "production";
  if (u.protocol !== "https:" && !(isDev && u.protocol === "http:")) {
    throw new Error("Webhook URL must start with https://");
  }
  const host = u.hostname.toLowerCase();
  const blocked =
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "[::1]" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^0\./.test(host);
  if (blocked && !isDev) throw new Error("Webhook URL must be a public address.");
}

function signBody(secret: string, timestamp: string, body: string) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type HookRow = { id: string; url: string; events: string[]; secret: string | null };

async function deliver(userId: string, hook: HookRow, event: string, payload: unknown) {
  const timestamp = new Date().toISOString();
  const body = JSON.stringify({ event, timestamp, data: payload });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "HealthMate-Webhooks/1.0",
    "X-HealthMate-Event": event,
    "X-HealthMate-Timestamp": timestamp,
  };
  if (hook.secret) headers["X-HealthMate-Signature"] = `sha256=${signBody(hook.secret, timestamp, body)}`;

  let attempts = 0;
  let statusCode: number | null = null;
  let error: string | null = null;
  let success = false;

  while (attempts < MAX_ATTEMPTS && !success) {
    attempts++;
    try {
      await assertSafeWebhookUrl(hook.url);
      const res = await fetch(hook.url, {
        method: "POST",
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      statusCode = res.status;
      success = res.ok;
      error = success ? null : `HTTP ${res.status}`;
    } catch (e) {
      error = e instanceof Error ? e.message : "Delivery failed";
    }
    if (!success && attempts < MAX_ATTEMPTS) await sleep(attempts * 1000); // 1s, 2s backoff
  }

  await supabaseAdmin.from("webhook_deliveries").insert({
    webhook_id: hook.id,
    user_id: userId,
    event,
    success,
    status_code: statusCode,
    attempts,
    error,
  });
}

/**
 * Send an event to every webhook this patient registered that subscribes to it.
 * Each request is signed (X-HealthMate-Signature = HMAC-SHA256 of "timestamp.body"),
 * retried up to 3 times, and logged in webhook_deliveries.
 */
export async function fireWebhooks(userId: string, event: string, payload: unknown): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("webhooks")
    .select("id,url,events,secret")
    .eq("user_id", userId);
  if (error || !data) return;
  const matching = (data as HookRow[]).filter((h) => h.events.includes("*") || h.events.includes(event));
  await Promise.allSettled(matching.map((h) => deliver(userId, h, event, payload)));
}
