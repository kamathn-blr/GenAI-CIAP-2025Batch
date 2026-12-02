import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/logout
 * Clears active Supabase SSR authentication cookies.
 */
export async function POST() {
  try {
    const supabase = createServerSupabaseClient();
    await supabase.auth.signOut();
    return NextResponse.json({ loggedOut: true });
  } catch {
    return NextResponse.json({ loggedOut: true });
  }
}
