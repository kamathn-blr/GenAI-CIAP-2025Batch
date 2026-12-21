import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  createPublicWebhookDeliveryReport,
  dispatchWebhook,
  computeWebhookSignature,
  verifyWebhookDelivery,
} from '../lib/webhook.js';
import { POST as verifyPost } from '../app/api/v1/webhook-verify/route.js';
import { POST as convertPost } from '../app/api/v1/convert/route.js';
import { POST as webhookDemoPost } from '../app/api/v1/webhook-demo/route.js';

function createAtomicReplayStore(initialNowSeconds) {
  const claims = new Map();
  let nowSeconds = initialNowSeconds;
  return {
    setNow(value) {
      nowSeconds = value;
    },
    async claim({ deliveryId, expiresAtSeconds }) {
      if ((claims.get(deliveryId) || 0) <= nowSeconds) claims.delete(deliveryId);
      if (claims.has(deliveryId)) return { claimed: false };
      claims.set(deliveryId, expiresAtSeconds);
      return { claimed: true };
    },
  };
}

test('Webhook Dispatcher: Computes valid HMAC SHA-256 signature and passes verification', async () => {
  const secret = 'whsec_btin337_ciap_99481a';
  const origFetch = globalThis.fetch;
  let capturedInit = null;

  globalThis.fetch = async (_url, init) => {
    capturedInit = init;
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  };

  try {
    const report = await dispatchWebhook({
      webhookUrl: 'http://localhost:3000/api/v1/webhook-demo',
      allowLocalDemo: true,
      payload: { event: 'code.conversion.completed', test: true },
      signingSecret: secret,
    });

    assert.equal(report.dispatched, true);
    assert.equal(report.statusCode, 200);
    assert.equal(report.ok, true);

    const payloadStr = JSON.stringify(report.payload);
    assert.equal(capturedInit.body, payloadStr);

    const timestampSeconds = capturedInit.headers['X-JForge-Signature'].match(/t=(\d+)/)[1];
    const expectedHex = crypto.createHmac('sha256', secret).update(`${timestampSeconds}.${payloadStr}`).digest('hex');
    assert.equal(computeWebhookSignature(report.payload, secret, timestampSeconds), expectedHex);
    assert.equal(report.headers['X-Signature-SHA256'], `sha256=${expectedHex}`);
    assert.ok(report.headers['X-JForge-Signature'].endsWith(`v1=${expectedHex}`));

    // Ensure raw secret base64 is NOT leaked in signature header
    const leakedPrefix = Buffer.from(secret).toString('base64').slice(0, 12);
    assert.equal(report.headers['X-JForge-Signature'].includes(leakedPrefix), false);

    // End-to-end check against POST /api/v1/webhook-verify
    const verifyRes = await verifyPost({
      json: async () => ({
        payload: report.payload,
        signature: report.headers['X-JForge-Signature'],
        secret,
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.verified, true);
    assert.equal(verifyJson.computed_signature, expectedHex);

    // Also verify v1= format from X-JForge-Signature works
    const verifyV1Res = await verifyPost({
      json: async () => ({
        payload: report.payload,
        signature: report.headers['X-JForge-Signature'],
        secret,
      }),
    });
    const verifyV1Json = await verifyV1Res.json();
    assert.equal(verifyV1Json.verified, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Webhook receiver verification rejects stale, malformed, and replayed timestamped deliveries', async () => {
  const secret = 'whsec_replay_test_secret';
  const nowSeconds = 1_700_000_000;
  const store = createAtomicReplayStore(nowSeconds);
  const body = '{"id":"wh_replay","event":"test"}';
  const digest = computeWebhookSignature(body, secret, nowSeconds);
  const signatureHeader = `t=${nowSeconds},v1=${digest}`;

  const accepted = await verifyWebhookDelivery({
    body, signatureHeader, deliveryId: 'wh_replay', signingSecret: secret, nowSeconds, replayStore: store.claim,
  });
  assert.equal(accepted.valid, true);
  const replay = await verifyWebhookDelivery({
    body, signatureHeader, deliveryId: 'wh_replay', signingSecret: secret, nowSeconds, replayStore: store.claim,
  });
  assert.equal(replay.statusCode, 409);

  const stale = await verifyWebhookDelivery({
    body,
    signatureHeader: `t=${nowSeconds - 301},v1=${computeWebhookSignature(body, secret, nowSeconds - 301)}`,
    deliveryId: 'wh_stale',
    signingSecret: secret,
    nowSeconds,
    replayStore: store.claim,
  });
  assert.equal(stale.statusCode, 401);

  const malformed = await verifyWebhookDelivery({
    body,
    signatureHeader: `t=invalid,v1=${digest}`,
    deliveryId: 'wh_malformed',
    signingSecret: secret,
    nowSeconds,
    replayStore: store.claim,
  });
  assert.equal(malformed.statusCode, 401);
});

test('Webhook replay claims are atomic under concurrency and reusable only after expiration', async () => {
  const secret = 'whsec_concurrency_test_secret';
  const initialNow = 1_700_000_000;
  const store = createAtomicReplayStore(initialNow);
  const body = '{"id":"wh_concurrent","event":"test"}';
  const signature = `t=${initialNow},v1=${computeWebhookSignature(body, secret, initialNow)}`;
  const request = () => verifyWebhookDelivery({
    body,
    signatureHeader: signature,
    deliveryId: 'wh_concurrent',
    signingSecret: secret,
    nowSeconds: initialNow,
    replayStore: store.claim,
  });

  const results = await Promise.all(Array.from({ length: 20 }, request));
  assert.equal(results.filter((result) => result.valid).length, 1);
  assert.equal(results.filter((result) => result.statusCode === 409).length, 19);

  const laterNow = initialNow + 301;
  store.setNow(laterNow);
  const laterSignature = `t=${laterNow},v1=${computeWebhookSignature(body, secret, laterNow)}`;
  const afterExpiration = await verifyWebhookDelivery({
    body,
    signatureHeader: laterSignature,
    deliveryId: 'wh_concurrent',
    signingSecret: secret,
    nowSeconds: laterNow,
    replayStore: store.claim,
  });
  assert.equal(afterExpiration.valid, true);
});

test('Webhook verification fails closed when durable replay storage is unavailable', async () => {
  const secret = 'whsec_storage_failure_secret';
  const nowSeconds = 1_700_000_000;
  const body = '{"id":"wh_storage_failure"}';
  const signatureHeader = `t=${nowSeconds},v1=${computeWebhookSignature(body, secret, nowSeconds)}`;
  const result = await verifyWebhookDelivery({
    body,
    signatureHeader,
    deliveryId: 'wh_storage_failure',
    signingSecret: secret,
    nowSeconds,
    replayStore: async () => { throw new Error('database unavailable'); },
  });
  assert.equal(result.statusCode, 503);
  assert.equal(result.valid, false);
});

test('Webhook demo accepts signed fresh deliveries and never echoes signature material', async () => {
  const originalSecret = process.env.WEBHOOK_SECRET;
  const secret = 'whsec_demo_receiver_secret_at_least_32';
  process.env.WEBHOOK_SECRET = secret;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ id: 'wh_demo_fresh', event: 'code.conversion.completed' });
  const signature = `t=${nowSeconds},v1=${computeWebhookSignature(body, secret, nowSeconds)}`;
  const store = createAtomicReplayStore(nowSeconds);
  const makeRequest = () =>
    new Request('http://localhost:3000/api/v1/webhook-demo', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-jforge-delivery': 'wh_demo_fresh',
        'x-jforge-signature': signature,
      },
      body,
    });

  try {
    const accepted = await webhookDemoPost(makeRequest(), { replayStore: store.claim });
    assert.equal(accepted.status, 200);
    const acceptedBody = await accepted.json();
    assert.equal(acceptedBody.received, true);
    assert.equal(acceptedBody.signature, undefined);

    const replay = await webhookDemoPost(makeRequest(), { replayStore: store.claim });
    assert.equal(replay.status, 409);
  } finally {
    if (originalSecret === undefined) delete process.env.WEBHOOK_SECRET;
    else process.env.WEBHOOK_SECRET = originalSecret;
  }
});

test('Webhook Dispatcher: Fails gracefully without throwing on invalid URL', async () => {
  const report = await dispatchWebhook({
    webhookUrl: 'http://localhost:9999/non-existent-port',
    payload: { event: 'code.conversion.completed' },
  });

  assert.equal(report.dispatched, false);
  assert.ok(report.deliveryId);
  assert.ok(report.error);
});

test('Convert Route: Dispatches relative webhook_url without exposing server HMAC headers', async () => {
  process.env.APP_API_KEY = 'ciap-test-gateway-key-2026-at-least-32';
  process.env.WEBHOOK_SECRET = 'whsec_test_server_secret_99481a_at_least_32';
  const origGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const origFetch = globalThis.fetch;
  let capturedUrl = '';

  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/api/v1/webhook-demo')) {
      capturedUrl = String(url);
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }
    return origFetch(url, init);
  };

  try {
    const req = new Request('http://localhost:3000/api/v1/convert', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': 'ciap-test-gateway-key-2026-at-least-32',
      },
      body: JSON.stringify({
        python_code: 'print(42)',
        java_version: '17',
        webhook_url: '/api/v1/webhook-demo',
      }),
    });

    const res = await convertPost(req);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(capturedUrl, 'http://localhost:3000/api/v1/webhook-demo');
    assert.equal(data.webhook_delivery.dispatched, true);
    assert.equal(data.webhook_delivery.status_code, 200);
    assert.equal(data.webhook_delivery.headers['X-Signature-SHA256'], undefined);
    assert.equal(data.webhook_delivery.headers['X-JForge-Signature'], undefined);
    assert.equal(data.webhook_delivery.signature, undefined);
    assert.equal(data.webhook_delivery.signature_redacted, true);
  } finally {
    globalThis.fetch = origFetch;
    if (origGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = origGeminiKey;
    }
  }
});

test('Public webhook report only includes signature headers for a caller-provided secret', () => {
  const report = {
    dispatched: true,
    deliveryId: 'wh_test',
    targetUrl: 'https://example.com/hook',
    statusCode: 200,
    ok: true,
    headers: {
      'Content-Type': 'application/json',
      'X-Event-Type': 'test.event',
      'X-Signature-SHA256': 'sha256=server-derived-hmac',
      'X-JForge-Signature': 't=1,v1=server-derived-hmac',
    },
    payload: { ok: true },
  };

  const redacted = createPublicWebhookDeliveryReport(report);
  assert.equal(redacted.headers['X-Signature-SHA256'], undefined);
  assert.equal(redacted.signature_redacted, true);

  const customSecretReport = createPublicWebhookDeliveryReport(report, { includeSignature: true });
  assert.equal(customSecretReport.headers['X-Signature-SHA256'], 'sha256=server-derived-hmac');
  assert.equal(customSecretReport.signature_redacted, false);
});
