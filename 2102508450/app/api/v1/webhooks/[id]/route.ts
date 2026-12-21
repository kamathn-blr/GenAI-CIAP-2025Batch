import { NextRequest, NextResponse } from "next/server";
import { authorizeApiKey } from "@/lib/api-auth";
import { all, remove } from "@/lib/store";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  try {
    const existing = (await all<{ id: string }>("webhooks")).find(item => item.id === params.id);
    if (!existing) return NextResponse.json({ error: "Webhook not found." }, { status: 404 });
    await remove("webhooks", params.id);
    return NextResponse.json({ deleted: true, id: params.id });
  } catch { return NextResponse.json({ error: "Could not delete webhook." }, { status: 503 }); }
}
