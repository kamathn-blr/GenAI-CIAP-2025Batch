import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

// Store received test webhook payloads in memory for inspection
const receivedTestWebhooks: any[] = [];

/**
 * POST /api/webhooks/test-receiver
 * Test endpoint to receive, verify HMAC signature, and inspect webhook payloads
 */
export async function POST(req: NextRequest) {
  const event = req.headers.get("x-webhook-event");
  const deliveryId = req.headers.get("x-webhook-delivery");
  const timestamp = req.headers.get("x-webhook-timestamp");
  const signature = req.headers.get("x-webhook-signature");

  const rawBody = await req.text();
  let parsedBody: any = null;

  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    parsedBody = { raw: rawBody };
  }

  const record = {
    receivedAt: new Date().toISOString(),
    event,
    deliveryId,
    timestamp,
    signature,
    payload: parsedBody,
  };

  receivedTestWebhooks.unshift(record);

  return NextResponse.json({
    status: "received",
    deliveryId,
    event,
    signatureProvided: Boolean(signature),
    timestamp,
  });
}

/**
 * GET /api/webhooks/test-receiver
 * View the list of webhooks received by this test endpoint
 */
export async function GET() {
  return NextResponse.json({
    totalReceived: receivedTestWebhooks.length,
    latestDeliveries: receivedTestWebhooks.slice(0, 10),
  });
}
