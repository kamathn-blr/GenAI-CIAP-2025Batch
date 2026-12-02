import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { EmailOtpType } from "@supabase/supabase-js";

/**
 * GET /auth/callback
 * Exchanges Supabase Auth PKCE ?code=... or ?token_hash=...&type=recovery
 * for an authenticated browser SSR cookie session, then redirects safely to `next`.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const rawNext = searchParams.get("next") || "/reset-password";

  // Prevent open redirect attacks: only allow relative in-app paths
  const safeNext =
    rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/reset-password";

  const supabase = createServerSupabaseClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, req.url));
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, req.url));
    }
  }

  return NextResponse.redirect(
    new URL("/reset-password?error=invalid_or_expired", req.url)
  );
}
