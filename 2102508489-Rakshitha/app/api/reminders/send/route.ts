import { NextResponse } from "next/server";
import { requireUser } from "@/lib/route-guard";
import { buildDigest } from "@/lib/digest";
import { getUserEmail, sendEmail } from "@/lib/email";

/** "Send me my reminders now" — used by the Profile page to test email delivery. */
export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const to = await getUserEmail(auth.userId);
  if (!to) return NextResponse.json({ error: "No email address on this account." }, { status: 400 });
  const digest = await buildDigest(auth.userId);
  const r = await sendEmail({ to, subject: digest.subject, html: digest.html, text: digest.text });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
  return NextResponse.json({ success: true, sentTo: to });
}
