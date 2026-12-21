import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiKey } from "@/lib/api-auth";
import { all, remove, save } from "@/lib/store";
import { dispatchWebhook } from "@/lib/webhooks";

const patchSchema = z.object({ title: z.string().min(1).max(180).optional(), content: z.string().max(5000).optional(), category: z.enum(["Academic", "Personal", "Finance", "Work", "Events", "Other"]).optional(), priority: z.enum(["Low", "Normal", "High", "Urgent"]).optional(), pinned: z.boolean().optional() }).strict();

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const item = (await all<{ id: string }>("notes")).find(row => row.id === params.id);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: "Note not found." }, { status: 404 });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data || {}).length) return NextResponse.json({ error: "Provide valid note fields to update.", details: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try {
    const prior = (await all<any>("notes")).find(row => row.id === params.id);
    if (!prior) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    const item = { ...prior, ...parsed.data, id: params.id, updatedAt: new Date().toISOString() };
    await save("notes", item);
    await dispatchWebhook("note.updated", item);
    return NextResponse.json({ item });
  } catch { return NextResponse.json({ error: "Could not update note." }, { status: 503 }); }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try {
    const prior = (await all<any>("notes")).find(row => row.id === params.id);
    if (!prior) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    await remove("notes", params.id);
    await dispatchWebhook("note.deleted", prior);
    return NextResponse.json({ deleted: true, id: params.id });
  } catch { return NextResponse.json({ error: "Could not delete note." }, { status: 503 }); }
}
