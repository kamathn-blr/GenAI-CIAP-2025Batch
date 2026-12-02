import { NextRequest, NextResponse } from "next/server";
import {
  generateApiKey,
  listApiKeys,
  apiErrorResponse,
} from "@/lib/api-auth";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";
import { CreateApiKeySchema } from "@/lib/validations";

/**
 * GET /api/keys
 * Lists metadata of all API keys (prefixes, creation dates, active status - never raw keys)
 */
export async function GET() {
  const sessionUser = await verifyAuthenticatedSession();
  if (!sessionUser || sessionUser.role !== "admin") {
    return apiErrorResponse("Forbidden: Admin session required.", sessionUser ? 403 : 401);
  }
  const keys = await listApiKeys();
  return NextResponse.json({ data: keys });
}

/**
 * POST /api/keys
 * Generates a new cryptographically secure API key and stores only its SHA-256 hash
 */
export async function POST(req: NextRequest) {
  const sessionUser = await verifyAuthenticatedSession();
  if (!sessionUser || sessionUser.role !== "admin") {
    return apiErrorResponse("Forbidden: Admin session required.", sessionUser ? 403 : 401);
  }
  const body = await req.json().catch(() => null);
  const parsed = CreateApiKeySchema.safeParse(body);

  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message || "Invalid key name.",
      400
    );
  }

  const { record, rawKey } = await generateApiKey(parsed.data.name);

  return NextResponse.json(
    {
      message: "API key generated successfully. Copy it now — it will not be shown again.",
      data: {
        ...record,
        rawKey,
      },
    },
    { status: 201 }
  );
}
