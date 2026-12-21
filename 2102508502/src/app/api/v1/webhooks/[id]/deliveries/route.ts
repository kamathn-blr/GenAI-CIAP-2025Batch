import { prisma } from "@/lib/prisma";
import { requireApi } from "@/lib/api-auth";
import { error, json, parsePage } from "@/lib/http";
import { z } from "zod";
const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) });
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi(request, "webhooks:manage", true); if (auth.response) return auth.response;
  const { id } = await params; const sub = await prisma.webhookSubscription.findUnique({ where: { id } }); if (!sub) return error("NOT_FOUND", "Webhook not found.", 404);
  const url = new URL(request.url); const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams)); if (!parsed.success) return error("VALIDATION_ERROR", "Invalid pagination parameters.", 400, parsed.error.issues);
  const { page, limit } = parsed.data; const { skip } = parsePage(url); const [data, total] = await Promise.all([prisma.webhookDelivery.findMany({ where: { subscriptionId: id }, include: { attemptLog: { orderBy: { attempt: "asc" } } }, orderBy: { createdAt: "desc" }, skip, take: limit }), prisma.webhookDelivery.count({ where: { subscriptionId: id } })]);
  return json(data, 200, { page, limit, total });
}
