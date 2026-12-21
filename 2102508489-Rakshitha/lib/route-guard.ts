import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";

type Guard = { ok: true; userId: string } | { ok: false; response: NextResponse };

/**
 * Use at the top of every signed-in API route:
 *   const auth = await requireUser(); if (!auth.ok) return auth.response;
 *   // auth.userId is the signed-in patient
 */
export async function requireUser(): Promise<Guard> {
  const userId = await getSessionUserId();
  if (userId) return { ok: true, userId };
  return {
    ok: false,
    response: NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401, headers: { "Cache-Control": "no-store, private" } },
    ),
  };
}
