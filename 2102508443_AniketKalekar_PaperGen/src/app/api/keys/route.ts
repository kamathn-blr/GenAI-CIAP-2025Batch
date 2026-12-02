import { NextResponse } from "next/server";
import { requireAdminPasscode } from "@/lib/adminAuth";
import { safeNextError } from "@/lib/apiError";
import { createRawApiKey } from "@/lib/apiKeyAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("pg_api_keys")
      .select("id, name, key_prefix, is_active, created_at, last_used_at")
      .order("created_at", { ascending: false });

    if (error) {
      return safeNextError(error, 500, "keys GET");
    }

    return NextResponse.json({ keys: data ?? [] });
  } catch (err) {
    return safeNextError(err, 500, "keys GET");
  }
}

export async function POST(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    if (!name) {
      return NextResponse.json(
        { error: "Key name is required." },
        { status: 400 }
      );
    }

    const { rawKey, keyHash, keyPrefix } = createRawApiKey();
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase
      .from("pg_api_keys")
      .insert({
        name,
        key_hash: keyHash,
        key_prefix: keyPrefix,
        is_active: true,
      })
      .select("id, name, key_prefix, is_active, created_at, last_used_at")
      .single();

    if (error) {
      return safeNextError(error, 500, "keys POST");
    }

    return NextResponse.json({ rawKey, key: data }, { status: 201 });
  } catch (err) {
    return safeNextError(err, 500, "keys POST");
  }
}
