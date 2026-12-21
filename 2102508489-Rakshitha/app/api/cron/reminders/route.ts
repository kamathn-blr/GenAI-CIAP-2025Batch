import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { buildDigest } from "@/lib/digest";
import { getUserEmail, sendEmail } from "@/lib/email";

export const maxDuration = 60;

/**
 * Called by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>"
 * automatically when a CRON_SECRET environment variable exists.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profiles, error } = await supabaseAdmin.from("patient_profiles").select("user_id").eq("email_reminders", true).limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sent = 0, skipped = 0, failed = 0;
  for (const p of profiles ?? []) {
    try {
      const digest = await buildDigest(p.user_id);
      const to = await getUserEmail(p.user_id);
      if (!digest.hasContent || !to) { skipped++; continue; }
      const r = await sendEmail({ to, subject: digest.subject, html: digest.html, text: digest.text });
      if (r.ok) sent++; else failed++;
    } catch {
      failed++;
    }
  }
  return NextResponse.json({ sent, skipped, failed });
}
