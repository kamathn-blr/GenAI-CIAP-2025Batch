import { createWebhook, deleteWebhook } from "@/lib/db";
import { type NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const wh = await createWebhook(body);
  return Response.json({ webhook: wh }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const { id } = await request.json();
  await deleteWebhook(id);
  return Response.json({ success: true });
}
