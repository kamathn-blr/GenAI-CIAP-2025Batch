import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { all, save } from "@/lib/store";

export const webhookEvents = [
  "reminder.created", "reminder.updated", "reminder.deleted",
  "note.created", "note.updated", "note.deleted",
  "command.interpreted", "notification.sent",
] as const;
export type WebhookEvent = (typeof webhookEvents)[number];
type Subscription = { id: string; url: string; events: WebhookEvent[]; secret: string; createdAt: string; active: boolean };

export function isSafeWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") return false;
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!hostname.includes(".") || hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) return false;
    const ipVersion = isIP(hostname);
    if (ipVersion === 4) {
      const [a,b] = hostname.split(".").map(Number);
      if (a === 10 || a === 127 || a === 0 || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168) return false;
    }
    if (ipVersion === 6 && (hostname === "::1" || hostname.startsWith("fc") || hostname.startsWith("fd") || hostname.startsWith("fe80:"))) return false;
    return true;
  } catch { return false; }
}

export async function createWebhook(input: { url: string; events: WebhookEvent[] }) {
  const subscription: Subscription = {
    id: crypto.randomUUID(), url: input.url, events: input.events,
    secret: randomBytes(32).toString("hex"), createdAt: new Date().toISOString(), active: true,
  };
  await save("webhooks", subscription);
  return subscription;
}

export async function dispatchWebhook(event: WebhookEvent, data: unknown) {
  try {
    const subscriptions = await all<Subscription>("webhooks");
    const eligible = subscriptions.filter(item => item.active && item.events.includes(event));
    await Promise.all(eligible.map(async subscription => {
    const id = crypto.randomUUID();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({ id, event, timestamp: new Date(Number(timestamp) * 1000).toISOString(), data });
    const signature = createHmac("sha256", subscription.secret).update(`${timestamp}.${body}`).digest("hex");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let status = 0;
    let detail = "";
    try {
      if (!isSafeWebhookUrl(subscription.url)) throw new Error("Webhook URL is not an allowed public HTTPS URL.");
      const response = await fetch(subscription.url, {
        method: "POST", headers: { "Content-Type": "application/json", "X-IIN-Event": event, "X-IIN-Delivery": id, "X-IIN-Timestamp": timestamp, "X-IIN-Signature": `sha256=${signature}` },
        body, signal: controller.signal, redirect: "error", cache: "no-store",
      });
      status = response.status;
      if (!response.ok) detail = `Endpoint returned HTTP ${response.status}.`;
    } catch (error) { detail = error instanceof Error ? error.message : "Webhook delivery failed."; }
    finally { clearTimeout(timeout); }
      try { await save("webhook_deliveries", { id, event, webhookId: subscription.id, status: status >= 200 && status < 300 ? "delivered" : "failed", httpStatus: status || null, detail, createdAt: new Date().toISOString() }); } catch { /* delivery logging must not fail the primary API request */ }
    }));
  } catch { /* a webhook outage must not undo or fail a successful primary operation */ }
}

export function verifyWebhookSignature(body: string, timestamp: string, signature: string, secret: string): boolean {
  if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`);
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
