import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { error, json } from "@/lib/http";

const schema = z.object({ id: z.string().min(1).max(200), type: z.string().min(1).max(100), createdAt: z.string(), apiVersion: z.string(), data: z.unknown() });
export async function POST(request: Request) {
  const raw = await request.text(); if (raw.length > 20_480) return error("PAYLOAD_TOO_LARGE", "Webhook payload is too large.", 413);
  let parsed; try { parsed = schema.parse(JSON.parse(raw)); } catch (cause) { return error("INVALID_JSON", "Invalid webhook payload.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  const timestamp = request.headers.get("x-webhook-timestamp") ?? ""; const signature = request.headers.get("x-webhook-signature") ?? "";
  if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return error("STALE_WEBHOOK", "Webhook timestamp is outside the five minute window.", 401);
  const secret = process.env.WEBHOOK_SIGNING_FALLBACK_SECRET ?? ""; const expected = `sha256=${createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex")}`; const a = Buffer.from(expected); const b = Buffer.from(signature);
  if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) return error("INVALID_SIGNATURE", "Webhook signature is invalid.", 401);
  const allowed = ["ticket.created", "ticket.updated", "ticket.resolved", "ticket.triaged", "kb.updated", "webhook.test"];
  if (!allowed.includes(parsed.type)) return error("UNKNOWN_EVENT", "Webhook event type is not supported.", 422);
  try { await prisma.incomingWebhookEvent.create({ data: { id: parsed.id, eventType: parsed.type } }); }
  catch { return error("REPLAYED_WEBHOOK", "Webhook event was already received.", 409); }
  return json({ accepted: true }, 200);
}
