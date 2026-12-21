import { NextRequest, NextResponse } from "next/server";
import { explainCodeUnified, InputValidationError } from "@/lib/ai-provider";
import { checkDemoRateLimit, getClientIp } from "@/lib/rate-limiter";
import { dispatchWebhook } from "@/lib/webhook";
import type { ExplainRequest, WebhookResult } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Partial<ExplainRequest> & {
      webhookUrl?: string;
      useDemoKey?: boolean;
    };

    const isDemo = Boolean(body.useDemoKey);

    // Apply rate limiting specifically for Demo Key usage to prevent quota exhaustion
    if (isDemo) {
      const clientIp = getClientIp(request.headers);
      const rateLimit = checkDemoRateLimit(clientIp);

      if (!rateLimit.allowed) {
        return NextResponse.json(
          {
            error:
              "Demo mode rate limit exceeded (15 requests per 10 minutes). Please provide your own API key to continue uninterrupted.",
          },
          {
            status: 429,
            headers: {
              "Retry-After": Math.ceil(rateLimit.resetInMs / 1000).toString(),
            },
          }
        );
      }
    }

    // Resolve API key securely on the server
    const resolvedApiKey = isDemo
      ? (process.env.GEMINI_API_KEY || "").trim()
      : (body.apiKey || "").trim();

    if (!resolvedApiKey) {
      return NextResponse.json(
        {
          error: isDemo
            ? "Server demo key is not configured. Please enter your own API key."
            : "Please enter your API key to proceed.",
        },
        { status: 400 }
      );
    }

    const explainRequest: ExplainRequest = {
      code: body.code ?? "",
      language: body.language ?? "Auto-detect",
      level: body.level ?? "Intermediate",
      model: isDemo ? "gemini-3.1-flash-lite" : body.model,
      apiKey: resolvedApiKey,
      baseUrl: isDemo ? undefined : body.baseUrl,
    };

    const explanation = await explainCodeUnified(explainRequest);

    // Webhook dispatch (non-blocking, never crashes main request, SSRF-protected)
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

    console.error("[CodeLens Internal API Error]:", err);

    const safeMessage =
      err instanceof Error
        ? err.message
        : "Failed to generate explanation. Please try again.";

    return NextResponse.json({ error: safeMessage }, { status: 500 });
  }
}
