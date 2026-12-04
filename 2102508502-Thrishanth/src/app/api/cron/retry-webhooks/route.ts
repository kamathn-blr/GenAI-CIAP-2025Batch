import { prisma } from "@/lib/prisma";
import { deliverWebhook } from "@/lib/webhooks";
import { error, json } from "@/lib/http";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return error("UNAUTHENTICATED", "Invalid cron secret.", 401);
  const pending = await prisma.webhookDelivery.findMany({ where: { status: "PENDING", attempts: { lt: 3 }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] }, include: { subscription: true }, take: 50 });
  await Promise.all(pending.map(({ id, subscription }) => deliverWebhook(id, subscription)));
  return json({ retried: pending.length });
}
