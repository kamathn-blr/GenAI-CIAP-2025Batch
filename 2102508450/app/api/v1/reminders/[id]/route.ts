import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiKey } from "@/lib/api-auth";
import { all, remove, save } from "@/lib/store";
import { dispatchWebhook } from "@/lib/webhooks";

const patchSchema = z.object({ title: z.string().min(1).max(180).optional(), description: z.string().max(2000).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), priority: z.enum(["Low", "Normal", "High", "Urgent"]).optional(), status: z.enum(["Upcoming", "Completed"]).optional(), channels: z.array(z.enum(["Web", "Telegram", "WhatsApp"])).optional(), category: z.string().max(80).optional() }).strict();

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const item = (await all<{ id: string }>("reminders")).find(row => row.id === params.id);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: "Reminder not found." }, { status: 404 });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data || {}).length) return NextResponse.json({ error: "Provide valid reminder fields to update.", details: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try {
    const prior = (await all<any>("reminders")).find(row => row.id === params.id);
    if (!prior) return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
    const item = { ...prior, ...parsed.data, id: params.id, updatedAt: new Date().toISOString() };
    await save("reminders", item);
    await dispatchWebhook("reminder.updated", item);
    return NextResponse.json({ item });
  } catch { return NextResponse.json({ error: "Could not update reminder." }, { status: 503 }); }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try {
    const prior = (await all<any>("reminders")).find(row => row.id === params.id);
    if (!prior) return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
    await remove("reminders", params.id);
    await dispatchWebhook("reminder.deleted", prior);
    return NextResponse.json({ deleted: true, id: params.id });
  } catch { return NextResponse.json({ error: "Could not delete reminder." }, { status: 503 }); }
}
