import { after } from "next/server";
import { fireWebhooks } from "./webhooks";
import { emailsEnabled, escapeHtml, getUserEmail, sendEmail } from "./email";

const EMAIL_EVENTS: Record<string, string> = {
  "appointments.created": "New appointment booked",
  "appointments.updated": "Appointment updated",
  "appointments.cancelled": "Appointment cancelled",
  "medications.created": "New medication added",
};

type Row = Record<string, unknown>;

function describe(event: string, d: Row): string {
  if (event.startsWith("appointments.")) {
    return `Dr. ${d.doctor} (${d.specialty}) on ${d.date} at ${String(d.time).slice(0, 5)}`;
  }
  const times = Array.isArray(d.times) ? (d.times as string[]).join(", ") : "";
  return `${d.name} ${d.dosage}, ${String(d.frequency).replace(/_/g, " ")}${times ? ` at ${times}` : ""}`;
}

async function emailChange(userId: string, event: string, data: Row) {
  const subject = EMAIL_EVENTS[event];
  if (!subject || !(await emailsEnabled(userId))) return;
  const to = await getUserEmail(userId);
  if (!to) return;
  const line = describe(event, data);
  await sendEmail({
    to,
    subject: `HealthMate: ${subject}`,
    text: `${subject}\n\n${line}`,
    html: `<div style="font-family:Arial,sans-serif"><h2>${escapeHtml(subject)}</h2><p>${escapeHtml(line)}</p><p style="color:#666;font-size:12px">You get this because email reminders are on in your HealthMate profile.</p></div>`,
  });
}

/**
 * Called after every appointment / medication change.
 * Runs after the response is sent so the user never waits for webhooks or email.
 */
export function emitEvent(userId: string, event: string, data: unknown) {
  after(async () => {
    await Promise.allSettled([fireWebhooks(userId, event, data), emailChange(userId, event, data as Row)]);
  });
}
