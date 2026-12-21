import crypto from "crypto";
import { authenticateApiKey } from "@/lib/apiKeyAuth";
import { safeV1Error } from "@/lib/apiError";
import { apiError, apiSuccess } from "@/lib/apiResponse";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  assertSafeWebhookUrl,
  UNSAFE_WEBHOOK_URL_MESSAGE,
  UnsafeWebhookUrlError,
} from "@/lib/urlSafety";
import { VALID_WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhooks";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("pg_webhooks")
      .select("id, api_key_id, url, events, is_active, created_at")
      .eq("api_key_id", auth.apiKey.id)
      .order("created_at", { ascending: false });

    if (error) {
      return safeV1Error(error, 500, "v1/webhooks GET");
    }

    return apiSuccess({ webhooks: data ?? [] }, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/webhooks GET");
  }
}

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return apiError("Invalid JSON request body.", 400);
    }

    const payload = body as { url?: unknown; events?: unknown };
    const url = typeof payload.url === "string" ? payload.url.trim() : "";

    try {
      await assertSafeWebhookUrl(url);
    } catch (err) {
      if (err instanceof UnsafeWebhookUrlError) {
        return apiError(UNSAFE_WEBHOOK_URL_MESSAGE, 400);
      }
      return apiError(UNSAFE_WEBHOOK_URL_MESSAGE, 400);
    }

    const events = Array.isArray(payload.events)
      ? payload.events.filter((e): e is WebhookEvent =>
          VALID_WEBHOOK_EVENTS.includes(e as WebhookEvent)
        )
      : [];

    if (events.length === 0) {
      return apiError(
        `Field 'events' must include at least one of: ${VALID_WEBHOOK_EVENTS.join(", ")}.`,
        400
      );
    }

    const secret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase
      .from("pg_webhooks")
      .insert({
        api_key_id: auth.apiKey.id,
        url,
        secret,
        events,
        is_active: true,
      })
      .select("id, api_key_id, url, secret, events, is_active, created_at")
      .single();

    if (error || !data) {
      return safeV1Error(error ?? new Error("Insert returned no data"), 500, "v1/webhooks POST");
    }

    return apiSuccess(
      {
        webhook: data,
        note: "Save this secret now, it won't be shown again",
      },
      201
    );
  } catch (err) {
    return safeV1Error(err, 500, "v1/webhooks POST");
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(request.url);
    let id = url.searchParams.get("id")?.trim();

    if (!id) {
      const body = await request.json().catch(() => null);
      if (body && typeof body === "object" && typeof (body as { id?: unknown }).id === "string") {
        id = (body as { id: string }).id.trim();
      }
    }

    if (!id) {
      return apiError("Webhook 'id' is required (query param or JSON body).", 400);
    }

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("pg_webhooks")
      .delete()
      .eq("id", id)
      .eq("api_key_id", auth.apiKey.id)
      .select("id")
      .single();

    if (error || !data) {
      return apiError("Webhook not found.", 404);
    }

    return apiSuccess({ deleted: true, id }, 200);
  } catch (err) {
    return safeV1Error(err, 500, "v1/webhooks DELETE");
  }
}
