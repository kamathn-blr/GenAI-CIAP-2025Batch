import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";
import { assertPublicWebhookTarget } from "@/lib/webhooks";

const events = ["ticket.created", "ticket.updated", "ticket.resolved", "ticket.triaged", "kb.updated", "webhook.test"] as const;
const schema = z.object({ url: z.string().url(), events: z.array(z.enum(events)).min(1), active: z.boolean().optional() });
export async function GET(request: Request) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  return json(await prisma.webhookSubscription.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, url: true, events: true, active: true, createdAt: true } }));
}
export async function POST(request: Request) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  let input; try { input = schema.parse(await request.json()); } catch (cause) { return error("VALIDATION_ERROR", "Invalid webhook subscription.", 400, cause instanceof z.ZodError ? cause.issues : undefined); }
  try { await assertPublicWebhookTarget(input.url); } catch (cause) { return error("INVALID_WEBHOOK_URL", cause instanceof Error ? cause.message : "Webhook URL is not allowed.", 400); }
  const secret = `whsec_${randomBytes(32).toString("hex")}`;
  const hook = await prisma.webhookSubscription.create({ data: { ...input, secret } });
  return json({ id: hook.id, url: hook.url, events: hook.events, active: hook.active, secret, warning: "Copy the signing secret now; it will not be shown again." }, 201);
}
