import { NextResponse } from "next/server";

/**
 * Guards admin-only UI routes (/api/webhooks, /api/keys) using ADMIN_PASSCODE.
 * Clients must send header `x-admin-passcode`.
 */
export function requireAdminPasscode(request: Request): NextResponse | null {
  const expected = process.env.ADMIN_PASSCODE?.trim();
  if (!expected) {
    return NextResponse.json(
      { error: "Admin access is not configured." },
      { status: 403 }
    );
  }

  const provided = request.headers.get("x-admin-passcode")?.trim();
  if (!provided || provided !== expected) {
    return NextResponse.json(
      { error: "Unauthorized. Valid x-admin-passcode header is required." },
      { status: 401 }
    );
  }

  return null;
}
