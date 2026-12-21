import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const userId = await getSessionUserId();
  let profileComplete = false;
  if (userId) {
    const { data } = await supabaseAdmin.from("patient_profiles").select("profile_completed").eq("user_id", userId).maybeSingle();
    profileComplete = data?.profile_completed === true;
  }
  return NextResponse.json({ authenticated: userId !== null, profileComplete }, {
    headers: { "Cache-Control": "no-store, private" },
  });
}
