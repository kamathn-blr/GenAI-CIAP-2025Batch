import { NextRequest, NextResponse } from "next/server";
import {
  addWebhookSubscription,
  deleteWebhookSubscription,
  dispatchWebhookEvent,
  getWebhookLogs,
  getWebhookSubscriptions,
  toggleWebhookSubscription,
  WebhookEventType,
} from "@/lib/webhooks";
import { WebhookSubscribeSchema } from "@/lib/validations";
import { apiErrorResponse } from "@/lib/api-auth";
import { verifyAuthenticatedSession } from "@/lib/auth-guard";

const validEvents: WebhookEventType[] = [
  "complaint.submitted",
  "complaint.assigned",
  "complaint.status_updated",
  "complaint.resolved",
];

async function requireAdminSession() {
  const sessionUser = await verifyAuthenticatedSession();
  if (!sessionUser || sessionUser.role !== "admin") {
    return apiErrorResponse("Forbidden: Admin session required.", sessionUser ? 403 : 401);
  }
  return null;
}

/**
 * GET /api/webhooks/manage
 * Returns all webhook subscriptions and delivery logs for the Admin Console
 */
export async function GET() {
  const denied = await requireAdminSession();
  if (denied) return denied;
  const [subscriptions, logs] = await Promise.all([
    getWebhookSubscriptions(),
    getWebhookLogs(),
  ]);
  return NextResponse.json({
    subscriptions,
    logs: logs.slice(0, 50),
  });
}

/**
 * POST /api/webhooks/manage
 * Registers a webhook subscription or triggers a test delivery from the Admin Console
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdminSession();
  if (denied) return denied;
  const body = await req.json().catch(() => null);

  if (body?.action === "test") {
    const event: WebhookEventType = validEvents.includes(body.event)
      ? body.event
      : "complaint.submitted";

    const logs = await dispatchWebhookEvent(event, {
      id: "cmp-test-001",
      ticketNumber: "CMP-2026-TEST",
      title: "Simulated Test Maintenance Event",
      category: "electrical",
      priority: "high",
      status: event === "complaint.resolved" ? "resolved" : "pending",
      building: "C Block",
      roomNumber: "C1",
    });

    return NextResponse.json({
      message: `Dispatched ${logs.length} test webhook delivery(s).`,
      logs,
    });
  }

  const parsed = WebhookSubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message || "Invalid webhook subscription payload.",
      400
    );
  }

  const eventTypes: WebhookEventType[] =
    parsed.data.eventTypes && parsed.data.eventTypes.length > 0
      ? parsed.data.eventTypes
      : validEvents;

  try {
    const subscription = await addWebhookSubscription(
      parsed.data.url,
      eventTypes,
      parsed.data.secret
    );
    return NextResponse.json({ subscription }, { status: 201 });
  } catch (err: any) {
    return apiErrorResponse(err.message, 400);
  }
}

/**
 * PATCH /api/webhooks/manage
 * Toggles a webhook subscription active/paused state
 */
export async function PATCH(req: NextRequest) {
  const denied = await requireAdminSession();
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body?.id) {
    return apiErrorResponse("Webhook 'id' is required.", 400);
  }
  const updated = await toggleWebhookSubscription(body.id);
  if (!updated) {
    return apiErrorResponse("Webhook subscription not found.", 404);
  }
  return NextResponse.json({ subscription: updated });
}

/**
 * DELETE /api/webhooks/manage?id=...
 * Removes a webhook subscription
 */
export async function DELETE(req: NextRequest) {
  const denied = await requireAdminSession();
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return apiErrorResponse("Query parameter 'id' is required.", 400);
  }
  const deleted = await deleteWebhookSubscription(id);
  if (!deleted) {
    return apiErrorResponse("Webhook subscription not found.", 404);
  }
  return NextResponse.json({ message: "Webhook subscription removed.", id });
}
