import { NextRequest, NextResponse } from "next/server";
import { listModelsUnified, InputValidationError } from "@/lib/ai-provider";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { apiKey, baseUrl, useDemoKey } = body as {
      apiKey?: string;
      baseUrl?: string;
      useDemoKey?: boolean;
    };

    if (useDemoKey) {
      return NextResponse.json({
        provider: "Gemini",
        models: [
          {
            id: "gemini-3.1-flash-lite",
            displayName: "Gemini 3.1 Flash-Lite (Demo)",
          },
        ],
      });
    }

    const resolvedKey = (apiKey || "").trim();

    const { provider, models } = await listModelsUnified(
      resolvedKey || undefined,
      baseUrl
    );

    return NextResponse.json({ provider, models });
  } catch (err) {
    if (err instanceof InputValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    console.error("[CodeLens Models API Error]:", err);

    const safeMessage =
      err instanceof Error
        ? err.message
        : "Failed to retrieve available models. Please verify your API key.";

    return NextResponse.json({ error: safeMessage }, { status: 500 });
  }
}
