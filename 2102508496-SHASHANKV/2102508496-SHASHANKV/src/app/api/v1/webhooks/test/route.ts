import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { dispatchWebhook } from "@/lib/webhook";

export async function POST(request: NextRequest) {
  const authError = validateApiKey(request);
  if (authError) return authError;

  try {
    const body = (await request.json()) as { webhookUrl?: string };

    if (!body.webhookUrl) {
      return NextResponse.json(
        { error: "webhookUrl is required" },
        { status: 400 }
      );
    }

    const result = await dispatchWebhook(body.webhookUrl, {
      event: "webhook.test",
      timestamp: new Date().toISOString(),
      status: "test",
      data: {
        message: "This is a test webhook from CodeLens API",
        service: "CodeLens",
      },
    });

    return NextResponse.json({ webhook: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
