import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

export type WebhookEventType =
  | "complaint.submitted"
  | "complaint.assigned"
  | "complaint.status_updated"
  | "complaint.resolved";

export interface WebhookSubscription {
  id: string;
  url: string;
  secret: string;
  eventTypes: WebhookEventType[];
  isActive: boolean;
  createdAt: string;
}

export interface WebhookLog {
  id: string;
  webhookId: string;
  url: string;
  event: WebhookEventType;
  payload: any;
  responseStatus?: number;
  responseBody?: string;
  errorMessage?: string;
  dispatchedAt: string;
  durationMs: number;
  success: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __globalWebhookSubscriptions: WebhookSubscription[] | undefined;
  // eslint-disable-next-line no-var
  var __globalWebhookLogs: WebhookLog[] | undefined;
}

if (!globalThis.__globalWebhookSubscriptions) {
  globalThis.__globalWebhookSubscriptions = [];
}
if (!globalThis.__globalWebhookLogs) {
  globalThis.__globalWebhookLogs = [];
}

const inMemorySubscriptions: WebhookSubscription[] = globalThis.__globalWebhookSubscriptions;
const inMemoryLogs: WebhookLog[] = globalThis.__globalWebhookLogs;

/**
 * Validates a webhook URL and protects against Server-Side Request Forgery (SSRF)
 */
export function validateWebhookUrl(urlString: string): {
  valid: boolean;
  error?: string;
} {
  try {
    const parsed = new URL(urlString);

    // 1. Must be http or https
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        valid: false,
        error: "Webhook URL must use HTTP or HTTPS protocol.",
      };
    }

    const host = parsed.hostname.toLowerCase();

    // 2. SSRF check for cloud metadata & link-local (always blocked)
    if (
      host === "169.254.169.254" ||
      host.startsWith("169.254.") ||
      host === "metadata.google.internal" ||
      host === "instance-data"
    ) {
      return {
        valid: false,
        error: "SSRF Protection: Access to cloud metadata endpoints is prohibited.",
      };
    }

    // 3. In production, prevent local network / loopback targets
    if (process.env.NODE_ENV === "production") {
      const isLoopback =
        host === "localhost" ||
        host.startsWith("127.") ||
        host === "0.0.0.0" ||
        host === "::1" ||
        host === "[::1]";
      const isPrivateIP =
        host.startsWith("10.") ||
        host.startsWith("192.168.") ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
        host.startsWith("fc") ||
        host.startsWith("fd") ||
        host.startsWith("fe80");

      if (isLoopback || isPrivateIP) {
        return {
          valid: false,
          error:
            "SSRF Protection: Webhooks targeting private or loopback networks are blocked in production.",
        };
      }
    }

    return { valid: true };
  } catch {
    return { valid: false, error: "Malformed webhook URL." };
  }
}

/**
 * Generates an HMAC SHA-256 signature for the webhook payload
 */
export function signWebhookPayload(
  payloadString: string,
  secret: string
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadString)
    .digest("hex");
}

function getAdminSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    supabaseUrl &&
    !supabaseUrl.includes("your-project") &&
    serviceKey &&
    !serviceKey.includes("your-supabase")
  ) {
    return createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Registers a new webhook subscription
 */
export async function addWebhookSubscription(
  url: string,
  eventTypes: WebhookEventType[],
  secret?: string
): Promise<WebhookSubscription> {
  const validation = validateWebhookUrl(url);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const generatedSecret =
    secret || `whsec_${crypto.randomBytes(20).toString("hex")}`;
  const sub: WebhookSubscription = {
    id: `wh_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    url,
    secret: generatedSecret,
    eventTypes,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data } = await supabase
        .from("webhook_subscriptions")
        .insert({
          url: sub.url,
          secret: sub.secret,
          event_types: sub.eventTypes,
          is_active: true,
        })
        .select()
        .single();
      if (data) {
        sub.id = data.id;
        sub.createdAt = data.created_at;
      }
    } catch {
      // fallback to memory
    }
  }

  inMemorySubscriptions.push(sub);
  return sub;
}

export async function getWebhookSubscriptions(): Promise<WebhookSubscription[]> {
  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("webhook_subscriptions")
        .select("*")
        .order("created_at", { ascending: false });
      if (!error && data && data.length > 0) {
        return data.map((row) => ({
          id: row.id,
          url: row.url,
          secret: row.secret,
          eventTypes: row.event_types as WebhookEventType[],
          isActive: row.is_active,
          createdAt: row.created_at,
        }));
      }
    } catch {
      // fallback
    }
  }
  return inMemorySubscriptions;
}

export async function getWebhookLogs(): Promise<WebhookLog[]> {
  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("webhook_logs")
        .select("*")
        .order("dispatched_at", { ascending: false })
        .limit(50);
      if (!error && data && data.length > 0) {
        return data.map((row) => ({
          id: row.id,
          webhookId: row.webhook_id,
          url: row.target_url || "",
          event: row.event as WebhookEventType,
          payload: row.payload,
          responseStatus: row.response_status,
          responseBody: row.response_body,
          errorMessage: row.error_message,
          dispatchedAt: row.dispatched_at,
          durationMs: row.duration_ms || 0,
          success: row.success,
        }));
      }
    } catch {
      // fallback
    }
  }
  return inMemoryLogs;
}

export async function deleteWebhookSubscription(id: string): Promise<boolean> {
  let deleted = false;
  const index = inMemorySubscriptions.findIndex((s) => s.id === id);
  if (index !== -1) {
    inMemorySubscriptions.splice(index, 1);
    deleted = true;
  }

  const supabase = getAdminSupabase();
  if (supabase && UUID_REGEX.test(id)) {
    try {
      const { error } = await supabase
        .from("webhook_subscriptions")
        .delete()
        .eq("id", id);
      if (!error) deleted = true;
    } catch {
      // ignore
    }
  }
  return deleted;
}

export async function toggleWebhookSubscription(
  id: string
): Promise<WebhookSubscription | null> {
  const sub = inMemorySubscriptions.find((s) => s.id === id);
  if (sub) {
    sub.isActive = !sub.isActive;
  }

  const supabase = getAdminSupabase();
  if (supabase && UUID_REGEX.test(id)) {
    try {
      const { data } = await supabase
        .from("webhook_subscriptions")
        .select("*")
        .eq("id", id)
        .single();
      if (data) {
        const nextActive = !data.is_active;
        const { data: updated } = await supabase
          .from("webhook_subscriptions")
          .update({ is_active: nextActive })
          .eq("id", id)
          .select()
          .single();
        if (updated) {
          return {
            id: updated.id,
            url: updated.url,
            secret: updated.secret,
            eventTypes: updated.event_types,
            isActive: updated.is_active,
            createdAt: updated.created_at,
          };
        }
      }
    } catch {
      // fallback
    }
  }
  return sub || null;
}

/**
 * Dispatches a webhook notification to all subscribed endpoints with HMAC signing and error handling
 */
export async function dispatchWebhookEvent(
  event: WebhookEventType,
  complaintData: any
): Promise<WebhookLog[]> {
  const payload = {
    event,
    complaintId: complaintData.id || complaintData.ticketNumber,
    timestamp: new Date().toISOString(),
    data: complaintData,
  };

  const payloadString = JSON.stringify(payload);
  const allSubs = await getWebhookSubscriptions();
  const matchingSubs = allSubs.filter(
    (s) => s.isActive && s.eventTypes.includes(event)
  );

  const deliveryLogs: WebhookLog[] = [];
  const supabase = getAdminSupabase();

  for (const sub of matchingSubs) {
    const startTime = Date.now();
    const deliveryId = `del_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const timestamp = new Date().toISOString();
    const signature = signWebhookPayload(payloadString, sub.secret);

    let success = false;
    let responseStatus: number | undefined;
    let responseBody: string | undefined;
    let errorMessage: string | undefined;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      const response = await fetch(sub.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "CampusFix-Webhook-Dispatcher/1.0",
          "X-Webhook-Event": event,
          "X-Webhook-Delivery": deliveryId,
          "X-Webhook-Timestamp": timestamp,
          "X-Webhook-Signature": `sha256=${signature}`,
        },
        body: payloadString,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      responseStatus = response.status;
      responseBody = await response.text().catch(() => "");
      success = response.ok;
    } catch (err: any) {
      success = false;
      errorMessage = err.name === "AbortError" ? "Delivery timed out (5s limit)" : err.message;
    }

    const durationMs = Date.now() - startTime;
    const log: WebhookLog = {
      id: deliveryId,
      webhookId: sub.id,
      url: sub.url,
      event,
      payload,
      responseStatus,
      responseBody: responseBody ? responseBody.slice(0, 500) : undefined,
      errorMessage,
      dispatchedAt: timestamp,
      durationMs,
      success,
    };

    if (supabase && UUID_REGEX.test(sub.id)) {
      try {
        await supabase.from("webhook_logs").insert({
          webhook_id: sub.id,
          target_url: sub.url,
          event,
          payload,
          response_status: responseStatus || null,
          response_body: log.responseBody || null,
          error_message: errorMessage || null,
          duration_ms: durationMs,
          success,
          dispatched_at: timestamp,
        });
      } catch {
        // ignore DB error
      }
    }

    inMemoryLogs.unshift(log);
    deliveryLogs.push(log);
  }

  return deliveryLogs;
}
