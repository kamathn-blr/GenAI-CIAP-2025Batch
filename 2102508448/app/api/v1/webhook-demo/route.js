import { NextResponse } from 'next/server.js';
import { checkRateLimit } from '../../../../lib/rate-limit.js';
import { MAX_CODE_CHARS } from '../../../../lib/security.js';
import { verifyWebhookDelivery } from '../../../../lib/webhook.js';

/**
 * POST /api/v1/webhook-demo
 * Mock Webhook Receiver Endpoint for live testing and CIA-P grading verification
 */
export async function POST(request, options = {}) {
  if (request?.headers?.get) {
    const rateLimit = checkRateLimit(request, { limit: 60, keyPrefix: 'whdemo:' });
    if (!rateLimit.allowed) {
      return rateLimit.response;
    }
  }

  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_CODE_CHARS * 2) {
      return NextResponse.json(
        {
          received: false,
          http_code: 413,
          status: 'error',
          error: 'Webhook demo payload exceeds maximum allowed size.',
        },
        { status: 413 }
      );
    }
    const payload = JSON.parse(rawBody);
    const eventType = request.headers.get('x-event-type') || payload.event || 'code.conversion.completed';
    const deliveryId = request.headers.get('x-jforge-delivery') || payload.id;
    const signature = request.headers.get('x-jforge-signature');
    const verification = await verifyWebhookDelivery({
      body: rawBody,
      signatureHeader: signature,
      deliveryId,
      ...(options.replayStore ? { replayStore: options.replayStore } : {}),
    });
    if (!verification.valid) {
      return NextResponse.json(
        {
          received: false,
          http_code: verification.statusCode,
          status: 'error',
          error: verification.error,
        },
        { status: verification.statusCode }
      );
    }

    return NextResponse.json(
      {
        received: true,
        http_code: 200,
        status: 'acknowledged',
        message: 'Webhook signature and delivery freshness verified.',
        delivery_id: deliveryId,
        event_type: eventType,
        timestamp: new Date().toISOString(),
        echo_payload: payload,
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        received: false,
        http_code: 400,
        status: 'error',
        error: 'Invalid JSON payload received by webhook mock endpoint.',
      },
      { status: 400 }
    );
  }
}
