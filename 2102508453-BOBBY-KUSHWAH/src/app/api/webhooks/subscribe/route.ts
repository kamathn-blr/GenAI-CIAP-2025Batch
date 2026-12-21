import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest, apiErrorResponse } from "@/lib/api-auth";
import {
  addWebhookSubscription,
  getWebhookSubscriptions,
  getWebhookLogs,
  WebhookEventType,
} from "@/lib/webhooks";
import { WebhookSubscribeSchema } from "@/lib/validations";

const validEventTypes: WebhookEventType[] = [
  "complaint.submitted",
  "complaint.assigned",
  "complaint.status_updated",
  "complaint.resolved",
];

/**
 * GET /api/webhooks/subscribe
 * Lists all active webhook subscriptions and recent delivery logs
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const [subscriptions, logs] = await Promise.all([
    getWebhookSubscriptions(),
    getWebhookLogs(),
  ]);

  return NextResponse.json({
    subscriptions,
    recentDeliveryLogs: logs.slice(0, 20),
  });
}

/**
 * POST /api/webhooks/subscribe
 * Registers a new webhook subscription with SSRF validation and signing secret
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.error || "Unauthorized", auth.statusCode || 401);
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = WebhookSubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiErrorResponse(
      parsed.error.issues[0]?.message || "Field 'url' is required.",
      400
    );
  }

  const requestedEvents: WebhookEventType[] =
    parsed.data.eventTypes && parsed.data.eventTypes.length > 0
      ? parsed.data.eventTypes
      : validEventTypes;

  try {
    const subscription = await addWebhookSubscription(
      parsed.data.url,
      requestedEvents,
      parsed.data.secret
    );

    return NextResponse.json(
      {
        message: "Webhook endpoint successfully registered.",
        subscription: {
          id: subscription.id,
          url: subscription.url,
          secret: subscription.secret,
          eventTypes: subscription.eventTypes,
          createdAt: subscription.createdAt,
          note: "Store your secret securely. Every webhook delivery includes 'X-Webhook-Signature: sha256=<hmac>' signed with this secret.",
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return apiErrorResponse(err.message, 400);
  }
}
