import crypto from 'crypto';
import { db } from '../config/db.js';

export async function dispatchWebhook(event, payload) {
  try {
    const activeWebhooks = await db.collection('webhooks').find({ is_active: true });
    if (!activeWebhooks.length) return;

    await Promise.all(activeWebhooks.map(async (webhook) => {
      const events = webhook.events || [];
      if (!events.includes(event) && !events.includes('*')) return;

      const body = JSON.stringify({
        id: crypto.randomUUID(),
        event,
        timestamp: new Date().toISOString(),
        data: payload,
      });
      const signature = crypto.createHmac('sha256', webhook.secret)
        .update(body)
        .digest('hex');

      let delivery;
      try {
        const response = await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'BrainSync-Webhooks/1.0',
            'X-BrainSync-Event': event,
            'X-BrainSync-Signature': `sha256=${signature}`,
          },
          body,
          signal: AbortSignal.timeout(10000),
        });
        delivery = {
          webhook_id: webhook.id,
          event,
          payload,
          status_code: response.status,
          response_status: response.status,
          success: response.ok,
          attempt: 1,
        };
      } catch (err) {
        delivery = {
          webhook_id: webhook.id,
          event,
          payload,
          status_code: 0,
          response_status: 0,
          success: false,
          attempt: 1,
          error_message: err.message,
        };
      }
      await db.collection('webhook_deliveries').create(delivery);
    }));
  } catch (err) {
    console.warn('[Webhook] Dispatch failed:', err.message);
  }
}

export async function testWebhook(webhookId) {
  const webhook = await db.collection('webhooks').findById(webhookId);
  if (!webhook) {
    throw new Error('Webhook not found.');
  }

  const payload = {
    message: 'BrainSync live webhook verification test ping.',
    platform: 'BrainSync Student Platform',
    webhook_id: webhook.id,
    timestamp: new Date().toISOString(),
  };

  const body = JSON.stringify({
    id: crypto.randomUUID(),
    event: 'ping',
    timestamp: new Date().toISOString(),
    data: payload,
  });

  const signature = crypto.createHmac('sha256', webhook.secret)
    .update(body)
    .digest('hex');

  let delivery;
  try {
    const response = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'BrainSync-Webhooks/1.0',
        'X-BrainSync-Event': 'ping',
        'X-BrainSync-Signature': `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(10000),
    });

    delivery = {
      webhook_id: webhook.id,
      event: 'ping',
      payload,
      status_code: response.status,
      response_status: response.status,
      success: response.ok,
      attempt: 1,
    };
  } catch (err) {
    delivery = {
      webhook_id: webhook.id,
      event: 'ping',
      payload,
      status_code: 0,
      response_status: 0,
      success: false,
      attempt: 1,
      error_message: err.message,
    };
  }

  const record = await db.collection('webhook_deliveries').create(delivery);
  return { ...delivery, id: record.id };
}
