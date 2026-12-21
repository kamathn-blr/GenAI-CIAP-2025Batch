import { NextRequest, NextResponse } from "next/server";
import { analyzeComplaintWithGemini } from "@/lib/gemini";
import { AiAnalyzeSchema } from "@/lib/validations";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await verifyAuthenticatedSession();
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Unauthorized: Sign in to use Gemini AI complaint analysis." },
        { status: 401 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = AiAnalyzeSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid request payload. 'description' string with at least 3 characters is required.",
        },
        { status: 400 }
      );
    }

    const { description, location } = parsed.data;

    const analysis = await analyzeComplaintWithGemini(
      description.trim(),
      typeof location === "string" ? location.trim() : undefined
    );

    return NextResponse.json(analysis, { status: 200 });
  } catch (error: any) {
    console.error("AI Analysis Route Error:", error);
    return NextResponse.json(
      {
        error: "Failed to perform AI complaint analysis.",
        details: error?.message || "Internal server error",
      },
      { status: 500 }
    );
  }
}

