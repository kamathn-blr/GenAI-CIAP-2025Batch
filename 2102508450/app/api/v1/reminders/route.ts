import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiKey } from "@/lib/api-auth";
import { all, save, demoMode } from "@/lib/store";
import { dispatchWebhook } from "@/lib/webhooks";

const schema = z.object({ id: z.string().optional(), title: z.string().min(1).max(180), description: z.string().max(2000).default(""), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), priority: z.enum(["Low", "Normal", "High", "Urgent"]).default("Normal"), status: z.enum(["Upcoming", "Completed"]).default("Upcoming"), channels: z.array(z.enum(["Web", "Telegram", "WhatsApp"])).default(["Web"]), category: z.string().max(80).default("Other") });

export async function GET(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try { return NextResponse.json({ items: await all("reminders"), demoMode }); }
  catch { return NextResponse.json({ error: "Could not read reminders." }, { status: 503 }); }
}

export async function POST(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid reminder.", details: parsed.error.flatten() }, { status: 400 });
  const item = { ...parsed.data, id: parsed.data.id || crypto.randomUUID(), createdAt: new Date().toISOString() };
  try {
    await save("reminders", item);
    await dispatchWebhook("reminder.created", item);
    return NextResponse.json({ item, demoMode }, { status: 201 });
  } catch { return NextResponse.json({ error: "Could not save reminder." }, { status: 503 }); }
}
