import "server-only";
import crypto from "crypto";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { assertSafeWebhookUrl } from "@/lib/urlSafety";

export type WebhookEvent = "paper.generated" | "paper.deleted";

export const VALID_WEBHOOK_EVENTS: WebhookEvent[] = [
  "paper.generated",
  "paper.deleted",
];

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

async function deliverWithRetry(
  url: string,
  secret: string,
  event: string,
  data: unknown,
  maxAttempts = 3
): Promise<number> {
  const body = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    data,
  });
  const signature = signWebhookPayload(body, secret);

  let lastStatus = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5_000);
    try {
      await assertSafeWebhookUrl(url);
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-papergen-signature": signature,
        },
        body,
        redirect: "manual",
        signal: controller.signal,
      });
      lastStatus = res.status;
      if (res.ok) {
        return res.status;
      }
    } catch {
      lastStatus = 0;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return lastStatus;
}

export async function dispatchWebhookEvent(
  event: WebhookEvent,
  data: unknown
): Promise<void> {
  try {
    const supabase = getSupabaseServerClient();
    const { data: webhooks, error } = await supabase
      .from("pg_webhooks")
      .select("id, url, secret, events")
      .eq("is_active", true)
      .contains("events", [event]);

    if (error || !webhooks || webhooks.length === 0) {
      return;
    }

    await Promise.all(
      webhooks.map(async (wh) => {
        const statusCode = await deliverWithRetry(wh.url, wh.secret, event, data, 3);
        await supabase.from("pg_webhook_logs").insert({
          webhook_id: wh.id,
          event,
          status_code: statusCode,
        });
      })
    );
  } catch {
    // Webhook delivery should never crash the primary request
  }
}

export async function sendTestWebhook(webhookId?: string): Promise<{
  sent: number;
  results: Array<{ webhook_id: string; status_code: number }>;
}> {
  const supabase = getSupabaseServerClient();
  let query = supabase
    .from("pg_webhooks")
    .select("id, url, secret")
    .eq("is_active", true);

  if (webhookId) {
    query = query.eq("id", webhookId);
  }

  const { data: webhooks, error } = await query;
  if (error) {
    throw new Error(`Failed to load webhooks: ${error.message}`);
  }

  if (!webhooks || webhooks.length === 0) {
    return { sent: 0, results: [] };
  }

  const sampleData = {
    id: "00000000-0000-0000-0000-000000000000",
    title: "Sample Test Paper",
    test: true,
  };

  const results = await Promise.all(
    webhooks.map(async (wh) => {
      const statusCode = await deliverWithRetry(
        wh.url,
        wh.secret,
        "paper.generated",
        sampleData,
        3
      );
      await supabase.from("pg_webhook_logs").insert({
        webhook_id: wh.id,
        event: "paper.generated",
        status_code: statusCode,
      });
      return { webhook_id: wh.id, status_code: statusCode };
    })
  );

  return { sent: results.length, results };
}
