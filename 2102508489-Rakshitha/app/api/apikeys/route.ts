import { type NextRequest } from "next/server";
import { hashKey } from "@/lib/auth";
import { getApiKeys, createApiKey, deleteApiKey } from "@/lib/db";
import { requireUser } from "@/lib/route-guard";
import { v4 as uuidv4 } from "uuid";

// Managing keys needs a signed-in session (no CORS: browsers on other sites must not call this).

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const keys = await getApiKeys(auth.userId);
  return Response.json({ keys });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const label = String((body as { label?: string }).label ?? "API Key").slice(0, 80);

  const rawKey = `hm_${uuidv4().replace(/-/g, "")}`;
  const prefix = rawKey.slice(0, 10) + "…";
  await createApiKey(auth.userId, { key_prefix: prefix, key_hash: hashKey(rawKey), label });
  // The full key is returned ONCE — the patient must save it.
  return Response.json({ key: rawKey, prefix, label }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  await deleteApiKey(auth.userId, id);
  return Response.json({ success: true });
}
