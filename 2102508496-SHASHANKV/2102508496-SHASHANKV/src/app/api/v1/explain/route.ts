import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { explainCodeUnified, InputValidationError } from "@/lib/ai-provider";
import { dispatchWebhook } from "@/lib/webhook";
import type { ExplainRequest, WebhookResult } from "@/lib/types";

export async function POST(request: NextRequest) {
  // 1. Mandatory client API key verification for external consumers
  const authError = validateApiKey(request);
  if (authError) return authError;

  try {
    const body = (await request.json().catch(() => ({}))) as Partial<ExplainRequest> & {
      webhookUrl?: string;
    };

    // Allow BYOK via header (supports x-provider-api-key or x-gemini-api-key)
    const headerApiKey =
      request.headers.get("x-provider-api-key") ||
      request.headers.get("x-gemini-api-key");
    const headerBaseUrl = request.headers.get("x-provider-base-url");

    const explainRequest: ExplainRequest = {
      code: body.code ?? "",
      language: body.language ?? "Auto-detect",
      level: body.level ?? "Intermediate",
      model: body.model,
      apiKey: headerApiKey ?? body.apiKey,
      baseUrl: headerBaseUrl ?? body.baseUrl,
    };

    const explanation = await explainCodeUnified(explainRequest);

    // Webhook dispatch with SSRF protection (non-blocking, never crashes main request)
    let webhook: WebhookResult | undefined;
    if (body.webhookUrl) {
      webhook = await dispatchWebhook(body.webhookUrl, {
        event: "code.explained",
        timestamp: new Date().toISOString(),
        status: "completed",
        data: explanation,
      });
    }

    return NextResponse.json({
      ...explanation,
      ...(webhook ? { webhook } : {}),
    });
  } catch (err) {
    if (err instanceof InputValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    console.error("[CodeLens v1 Explain API Error]:", err);

    const safeMessage =
      err instanceof Error
        ? err.message
        : "Internal server error occurred while processing explanation.";

    return NextResponse.json({ error: safeMessage }, { status: 500 });
  }
}
