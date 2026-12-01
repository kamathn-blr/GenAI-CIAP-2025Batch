import { getWebhooks } from "@/lib/db";

export async function GET() {
  const webhooks = await getWebhooks();
  return Response.json({ webhooks });
}
