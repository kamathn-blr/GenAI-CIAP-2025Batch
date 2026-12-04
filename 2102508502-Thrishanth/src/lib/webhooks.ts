import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export function webhookSignature(secret: string, timestamp: string, rawBody: string) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
}

export function verifyWebhookSignature(secret: string, timestamp: string, rawBody: string, signature: string) {
  const expected = Buffer.from(webhookSignature(secret, timestamp, rawBody)); const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isPrivateIp(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a >= 224);
  }
  const ip = address.toLowerCase();
  return ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb") || ip.startsWith("::ffff:127.") || ip.startsWith("::ffff:10.") || ip.startsWith("::ffff:192.168.");
}

export async function assertPublicWebhookTarget(rawUrl: string) {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:")) throw new Error("Webhook URL must use HTTPS.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    if (process.env.NODE_ENV !== "production") return;
    throw new Error("Webhook host must be publicly reachable.");
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) throw new Error("Webhook host must resolve only to public IP addresses.");
}

export async function dispatchWebhook(eventType: string, data: unknown, subscriptionId?: string) {
  const subscriptions = await prisma.webhookSubscription.findMany({ where: { active: true, events: { has: eventType }, ...(subscriptionId ? { id: subscriptionId } : {}) } });
  const queued = await Promise.all(subscriptions.map(async (subscription) => {
    const payload = { id: `evt_${randomUUID().replaceAll("-", "")}`, type: eventType, createdAt: new Date().toISOString(), apiVersion: "v1", data };
    const delivery = await prisma.webhookDelivery.create({ data: { subscriptionId: subscription.id, eventId: payload.id, eventType, payload: payload as Prisma.InputJsonValue } });
    return { deliveryId: delivery.id, subscription };
  }));
  after(async () => { await Promise.allSettled(queued.map(({ deliveryId, subscription }) => deliverWebhook(deliveryId, subscription))); });
}

export async function deliverWebhook(deliveryId: string, subscription: { id: string; url: string; secret: string }) {
  const delivery = await prisma.webhookDelivery.findUnique({ where: { id: deliveryId } }); if (!delivery) return;
  const rawBody = JSON.stringify(delivery.payload); const timestamp = Math.floor(Date.now() / 1000).toString(); const start = Date.now();
  let statusCode: number | undefined; let snippet = ""; let failed = false;
  try {
    await assertPublicWebhookTarget(subscription.url);
    const response = await fetch(subscription.url, { method: "POST", headers: { "Content-Type": "application/json", "X-Webhook-Id": delivery.eventId, "X-Webhook-Event": delivery.eventType, "X-Webhook-Timestamp": timestamp, "X-Webhook-Signature": webhookSignature(subscription.secret, timestamp, rawBody) }, body: rawBody, signal: AbortSignal.timeout(5000) });
    statusCode = response.status; snippet = (await response.text()).slice(0, 500); failed = !response.ok;
  } catch (cause) { failed = true; snippet = cause instanceof Error ? cause.message.slice(0, 500) : "Delivery failed"; }
  const attempts = delivery.attempts + 1;
  const durationMs = Date.now() - start;
  await prisma.$transaction([
    prisma.webhookAttempt.create({ data: { deliveryId, attempt: attempts, responseCode: statusCode, responseSnippet: snippet, durationMs } }),
    prisma.webhookDelivery.update({ where: { id: deliveryId }, data: { attempts, responseCode: statusCode, responseSnippet: snippet, durationMs, status: failed ? (attempts >= 3 ? "FAILED" : "PENDING") : "DELIVERED", nextAttemptAt: failed && attempts < 3 ? new Date(Date.now() + 30_000 * 2 ** (attempts - 1)) : null } }),
  ]);
}
