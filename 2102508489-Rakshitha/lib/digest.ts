import { supabaseAdmin } from "./supabase";
import { escapeHtml } from "./email";

const TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";

function dateInTz(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export async function buildDigest(userId: string) {
  const today = dateInTz(0);
  const inTwoDays = dateInTz(2);

  const [{ data: appts }, { data: meds }, { data: profile }] = await Promise.all([
    supabaseAdmin
      .from("appointments")
      .select("doctor,specialty,date,time,notes")
      .eq("user_id", userId)
      .eq("status", "upcoming")
      .gte("date", today)
      .lte("date", inTwoDays)
      .order("date")
      .order("time"),
    supabaseAdmin
      .from("medications")
      .select("name,dosage,frequency,times,start_date,end_date")
      .eq("user_id", userId)
      .eq("active", true)
      .lte("start_date", today),
    supabaseAdmin.from("patient_profiles").select("full_name").eq("user_id", userId).maybeSingle(),
  ]);

  const dueMeds = (meds ?? []).filter((m) => !m.end_date || m.end_date >= today);
  const name = profile?.full_name?.split(" ")[0] || "there";
  const hasContent = (appts?.length ?? 0) + dueMeds.length > 0;

  const apptHtml = (appts ?? [])
    .map((a) => `<li><b>${escapeHtml(a.date === today ? "Today" : a.date)} ${escapeHtml(String(a.time).slice(0, 5))}</b> — Dr. ${escapeHtml(a.doctor)} (${escapeHtml(a.specialty)})${a.notes ? ` — ${escapeHtml(a.notes)}` : ""}</li>`)
    .join("");
  const medHtml = dueMeds
    .map((m) => `<li><b>${escapeHtml(m.name)}</b> ${escapeHtml(m.dosage)} — ${escapeHtml((m.times ?? []).join(", ") || String(m.frequency).replace(/_/g, " "))}</li>`)
    .join("");

  const html = `<div style="font-family:Arial,sans-serif;max-width:560px">
<h2>Good morning, ${escapeHtml(name)} 👋</h2>
<h3>Appointments in the next 3 days</h3>${apptHtml ? `<ul>${apptHtml}</ul>` : "<p>Nothing scheduled.</p>"}
<h3>Today's medications</h3>${medHtml ? `<ul>${medHtml}</ul>` : "<p>No medications scheduled.</p>"}
<p style="color:#666;font-size:12px">HealthMate reminders. Turn these emails off any time in your profile. This is not medical advice.</p></div>`;

  const text = [
    `Good morning, ${name}`,
    "Appointments:",
    ...(appts ?? []).map((a) => `- ${a.date} ${String(a.time).slice(0, 5)} Dr. ${a.doctor}`),
    "Medications today:",
    ...dueMeds.map((m) => `- ${m.name} ${m.dosage} (${(m.times ?? []).join(", ")})`),
  ].join("\n");

  return { hasContent, html, text, subject: "HealthMate: your reminders for today" };
}
