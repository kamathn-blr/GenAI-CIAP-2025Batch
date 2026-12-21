import { NextRequest, NextResponse } from "next/server";
import { revokeApiKey, apiErrorResponse } from "@/lib/api-auth";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";

/**
 * DELETE /api/keys/[id]
 * Revokes an existing API key so it can no longer authenticate external requests
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const sessionUser = await verifyAuthenticatedSession();
  if (!sessionUser || sessionUser.role !== "admin") {
    return apiErrorResponse("Forbidden: Admin session required.", sessionUser ? 403 : 401);
  }
  const { id } = params;
  const revoked = await revokeApiKey(id);

  if (!revoked) {
    return apiErrorResponse(`API key '${id}' not found.`, 404);
  }

  return NextResponse.json({
    message: "API key revoked successfully.",
    id,
  });
}

