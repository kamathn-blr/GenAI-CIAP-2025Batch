import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { safeV1Error } from "@/lib/apiError";
import { apiSuccess } from "@/lib/apiResponse";
import { sendTestWebhook } from "@/lib/webhooks";

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const webhookId =
      body && typeof body === "object" && typeof (body as { webhook_id?: unknown }).webhook_id === "string"
        ? (body as { webhook_id: string }).webhook_id.trim()
        : undefined;

    const result = await sendTestWebhook(webhookId);
    return apiSuccess(result, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/webhooks/test POST");
  }
}
