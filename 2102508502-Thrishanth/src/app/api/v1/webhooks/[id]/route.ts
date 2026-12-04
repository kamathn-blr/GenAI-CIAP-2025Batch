import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json } from "@/lib/http";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const { id } = await params; const hook = await prisma.webhookSubscription.findUnique({ where: { id }, select: { id: true, url: true, events: true, active: true, createdAt: true } });
  return hook ? json(hook) : error("NOT_FOUND", "Webhook not found.", 404);
}
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const { id } = await params; const found = await prisma.webhookSubscription.findUnique({ where: { id } }); if (!found) return error("NOT_FOUND", "Webhook not found.", 404);
  await prisma.webhookSubscription.update({ where: { id }, data: { active: false } }); return json({ id, active: false });
}
