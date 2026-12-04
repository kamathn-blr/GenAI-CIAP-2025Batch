import { NextRequest, NextResponse } from "next/server";

/**
 * Validates the x-api-key header against CLIENT_API_KEYS env var.
 * Returns null if authentication passes, or an error NextResponse otherwise.
 */
export function validateApiKey(request: NextRequest): NextResponse | null {
  const apiKey = request.headers.get("x-api-key");

  if (!apiKey) {
    return NextResponse.json(
      { error: "Unauthorized", details: "Missing x-api-key header" },
      { status: 401 }
    );
  }

  const validKeys = (process.env.CLIENT_API_KEYS ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  if (validKeys.length === 0) {
    return NextResponse.json(
      { error: "Server configuration error", details: "No CLIENT_API_KEYS configured" },
      { status: 500 }
    );
  }

  if (!validKeys.includes(apiKey)) {
    return NextResponse.json(
      { error: "Forbidden", details: "Invalid API key" },
      { status: 403 }
    );
  }

  return null; // Auth passed
}
