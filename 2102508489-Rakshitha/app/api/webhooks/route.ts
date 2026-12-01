import { type NextRequest } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { getWebhooks, createWebhook, deleteWebhook } from "@/lib/db";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  const webhooks = await getWebhooks(userId);
  return Response.json({ webhooks }, { headers: CORS });
}

/** Register a webhook. The response includes the signing `secret` — use it to verify X-HealthMate-Signature. */
export async function POST(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  try {
    const { url, events, label } = await request.json();
    if (!url) return Response.json({ error: "url is required." }, { status: 400, headers: CORS });
    const webhook = await createWebhook(userId, { url, events, label });
    return Response.json({ webhook }, { status: 201, headers: CORS });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400, headers: CORS });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = await validateApiKey(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return Response.json({ error: "id query param required." }, { status: 400, headers: CORS });
  await deleteWebhook(userId, id);
  return Response.json({ success: true }, { headers: CORS });
}
