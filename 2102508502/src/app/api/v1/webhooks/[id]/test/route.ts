import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";
import { dispatchWebhook } from "@/lib/webhooks";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const { id } = await params; const sub = await prisma.webhookSubscription.findUnique({ where: { id } }); if (!sub) return error("NOT_FOUND", "Webhook not found.", 404);
  await dispatchWebhook("webhook.test", { message: "Northstar webhook test", subscriptionId: id }, id); return json({ queued: true }, 202);
}
