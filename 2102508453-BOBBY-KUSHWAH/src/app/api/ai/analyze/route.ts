import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import { analyzeComplaintWithGemini } from "@/lib/gemini";
import { AiAnalyzeSchema } from "@/lib/validations";

/**
 * POST /api/ai/analyze
 * External AI triage endpoint protected by API key authentication
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = AiAnalyzeSchema.safeParse(rawBody);

  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message ||
        "Field 'description' is required and must have at least 3 characters.",
      400
    );
  }

  const body = parsed.data;

  try {
    const analysis = await analyzeComplaintWithGemini(
      body.description.trim(),
      typeof body.location === "string" ? body.location.trim() : undefined
    );

    return NextResponse.json(
      {
        category: analysis.category,
        priority: analysis.priority,
        summary: analysis.summary,
        suggested_action: analysis.suggested_action,
        recommended_actions: analysis.recommended_actions,
        urgency_rationale: analysis.urgency_rationale,
        confidence: analysis.confidence,
        source: analysis.source,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return apiErrorResponse(
      error.message || "Failed to analyze complaint with Gemini AI.",
      500
    );
  }
}

