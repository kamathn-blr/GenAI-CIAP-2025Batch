import { type NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { getWebhookDeliveries } from "@/lib/db";

/** Last 50 webhook delivery attempts (status, attempts, error) for the key's owner. */
export async function GET(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const deliveries = await getWebhookDeliveries(userId);
  return Response.json({ deliveries });
}
