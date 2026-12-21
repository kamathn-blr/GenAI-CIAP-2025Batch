import { NextResponse } from "next/server";
import { requireAdminPasscode } from "@/lib/adminAuth";
import { safeNextError } from "@/lib/apiError";
import { sendTestWebhook } from "@/lib/webhooks";

export async function POST(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const body = await request.json().catch(() => ({}));
    const webhookId =
      typeof body?.webhook_id === "string" ? body.webhook_id.trim() : undefined;

    const result = await sendTestWebhook(webhookId);
    return NextResponse.json(result);
  } catch (err) {
    return safeNextError(err, 500, "webhooks/test POST");
  }
}
