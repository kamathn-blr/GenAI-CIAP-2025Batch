import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiKey } from "@/lib/api-auth";
import { all, save, demoMode } from "@/lib/store";
import { dispatchWebhook } from "@/lib/webhooks";

const schema = z.object({ id: z.string().optional(), title: z.string().min(1).max(180), content: z.string().max(5000).default(""), category: z.enum(["Academic", "Personal", "Finance", "Work", "Events", "Other"]).default("Other"), priority: z.enum(["Low", "Normal", "High", "Urgent"]).default("Normal"), pinned: z.boolean().default(false) });

export async function GET(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try { return NextResponse.json({ items: await all("notes"), demoMode }); }
  catch { return NextResponse.json({ error: "Could not read notes." }, { status: 503 }); }
}

export async function POST(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid note.", details: parsed.error.flatten() }, { status: 400 });
  const item = { ...parsed.data, id: parsed.data.id || crypto.randomUUID(), createdAt: new Date().toISOString() };
  try {
    await save("notes", item);
    await dispatchWebhook("note.created", item);
    return NextResponse.json({ item, demoMode }, { status: 201 });
  } catch { return NextResponse.json({ error: "Could not save note." }, { status: 503 }); }
}
