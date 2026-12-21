import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAdminPasscode } from "@/lib/adminAuth";
import { safeNextError } from "@/lib/apiError";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  assertSafeWebhookUrl,
  UNSAFE_WEBHOOK_URL_MESSAGE,
} from "@/lib/urlSafety";
import { VALID_WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhooks";

export async function GET(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const supabase = getSupabaseServerClient();
    const [{ data: webhooks, error: whErr }, { data: logs, error: logErr }] =
      await Promise.all([
        supabase
          .from("pg_webhooks")
          .select("id, url, events, is_active, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("pg_webhook_logs")
          .select("id, webhook_id, event, status_code, created_at")
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

    if (whErr) {
      return safeNextError(whErr, 500, "webhooks GET");
    }
    if (logErr) {
      return safeNextError(logErr, 500, "webhooks GET logs");
    }

    return NextResponse.json({
      webhooks: webhooks ?? [],
      logs: logs ?? [],
    });
  } catch (err) {
    return safeNextError(err, 500, "webhooks GET");
  }
}

export async function POST(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const body = await request.json().catch(() => null);
    const url = typeof body?.url === "string" ? body.url.trim() : "";

    try {
      await assertSafeWebhookUrl(url);
    } catch {
      return NextResponse.json(
        { error: UNSAFE_WEBHOOK_URL_MESSAGE },
        { status: 400 }
      );
    }

    const events = Array.isArray(body?.events)
      ? body.events.filter((e: unknown): e is WebhookEvent =>
          VALID_WEBHOOK_EVENTS.includes(e as WebhookEvent)
        )
      : [];

    if (events.length === 0) {
      return NextResponse.json(
        { error: "Select at least one event." },
        { status: 400 }
      );
    }

    const secret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase
      .from("pg_webhooks")
      .insert({
        url,
        secret,
        events,
        is_active: true,
      })
      .select("id, url, secret, events, is_active, created_at")
      .single();

    if (error || !data) {
      return safeNextError(error ?? new Error("Insert returned no data"), 500, "webhooks POST");
    }

    return NextResponse.json(
      {
        webhook: data,
        note: "Save this secret now, it won't be shown again",
      },
      { status: 201 }
    );
  } catch (err) {
    return safeNextError(err, 500, "webhooks POST");
  }
}

export async function DELETE(request: Request) {
  const denied = requireAdminPasscode(request);
  if (denied) return denied;

  try {
    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Webhook id is required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("pg_webhooks").delete().eq("id", id);

    if (error) {
      return safeNextError(error, 500, "webhooks DELETE");
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return safeNextError(err, 500, "webhooks DELETE");
  }
}
