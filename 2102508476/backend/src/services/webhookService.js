import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { env } from '../config/env.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerWebhook({ url, events = ['estimate.completed'], secret = '' }) {
  const db = getDb();
  const id = `wh_${crypto.randomUUID().slice(0, 12)}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO webhooks (id, url, events_json, secret, active, created_at)
     VALUES (?, ?, ?, ?, 1, ?)`
  ).run(id, url, JSON.stringify(events), secret, createdAt);

  return {
    id,
    url,
    events,
    hasSecret: Boolean(secret),
    active: true,
    createdAt,
  };
}

export function listWebhooks() {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, url, events_json, secret, active, created_at FROM webhooks ORDER BY created_at DESC')
    .all();

  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    events: JSON.parse(row.events_json),
    hasSecret: Boolean(row.secret),
    active: Boolean(row.active),
    createdAt: row.created_at,
  }));
}

export function getWebhookById(id) {
  const db = getDb();
  const row = db
    .prepare('SELECT id, url, events_json, secret, active, created_at FROM webhooks WHERE id = ?')
    .get(id);
  if (!row) return null;
  return {
    id: row.id,
    url: row.url,
    events: JSON.parse(row.events_json),
    secret: row.secret,
    active: Boolean(row.active),
    createdAt: row.created_at,
  };
}

export function deleteWebhook(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);
  return result.changes > 0;
}

export function getWebhookLogs(limit = 50) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, webhook_id, event, target_url, status, http_status, attempts, duration_ms, error_message, payload_json, created_at
       FROM webhook_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit);

  return rows.map((r) => ({
    id: r.id,
    webhookId: r.webhook_id,
    event: r.event,
    targetUrl: r.target_url,
    status: r.status,
    httpStatus: r.http_status,
    attempts: r.attempts,
    durationMs: r.duration_ms,
    errorMessage: r.error_message,
    payload: JSON.parse(r.payload_json),
    createdAt: r.created_at,
  }));
}

function logDelivery({
  webhookId,
  event,
  targetUrl,
  status,
  httpStatus,
  attempts,
  durationMs,
  errorMessage,
  payload,
}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO webhook_logs
     (id, webhook_id, event, target_url, status, http_status, attempts, duration_ms, error_message, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `whl_${crypto.randomUUID().slice(0, 12)}`,
    webhookId || null,
    event,
    targetUrl,
    status,
    httpStatus ?? null,
    attempts,
    durationMs,
    errorMessage || null,
    JSON.stringify(payload),
    new Date().toISOString()
  );
}

export async function deliverWebhook({ webhook, event, payload }) {
  const body = JSON.stringify(payload);
  const maxAttempts = env.webhookMaxRetries;
  const startTime = Date.now();
  let lastStatus = null;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.webhookTimeoutMs);

    try {
      const headers = {
        'Content-Type': 'application/json',
        'User-Agent': 'EngineeringEstimator-Webhook/1.0',
        'X-Webhook-Event': event,
        'X-Webhook-Attempt': String(attempt),
      };

      if (webhook.secret) {
        const signature = crypto
          .createHmac('sha256', webhook.secret)
          .update(body)
          .digest('hex');
        headers['X-Webhook-Signature'] = `sha256=${signature}`;
      }

      const response = await fetch(webhook.url, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      clearTimeout(timer);
      lastStatus = response.status;

      if (response.ok) {
        const durationMs = Date.now() - startTime;
        logDelivery({
          webhookId: webhook.id,
          event,
          targetUrl: webhook.url,
          status: 'delivered',
          httpStatus: response.status,
          attempts: attempt,
          durationMs,
          errorMessage: null,
          payload,
        });
        return {
          webhookId: webhook.id || null,
          url: webhook.url,
          status: 'delivered',
          httpStatus: response.status,
          attempts: attempt,
          durationMs,
        };
      }

      lastError = `HTTP ${response.status} ${response.statusText}`;
      // Do not retry on 4xx client errors except 429
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      clearTimeout(timer);
      lastError = err.name === 'AbortError' ? `Timeout after ${env.webhookTimeoutMs}ms` : err.message;
    }

    if (attempt < maxAttempts) {
      await sleep(300 * Math.pow(2, attempt - 1));
    }
  }

  const durationMs = Date.now() - startTime;
  logDelivery({
    webhookId: webhook.id,
    event,
    targetUrl: webhook.url,
    status: 'failed',
    httpStatus: lastStatus,
    attempts: maxAttempts,
    durationMs,
    errorMessage: lastError,
    payload,
  });

  return {
    webhookId: webhook.id || null,
    url: webhook.url,
    status: 'failed',
    httpStatus: lastStatus,
    attempts: maxAttempts,
    durationMs,
    error: lastError,
  };
}

export async function dispatchWebhookEvent(event, payload) {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, url, events_json, secret, active FROM webhooks WHERE active = 1')
    .all();

  const matching = rows
    .map((r) => ({
      id: r.id,
      url: r.url,
      events: JSON.parse(r.events_json),
      secret: r.secret,
    }))
    .filter((wh) => wh.events.includes(event) || wh.events.includes('*'));

  if (matching.length === 0) return [];

  return Promise.all(
    matching.map((webhook) => deliverWebhook({ webhook, event, payload }))
  );
}
