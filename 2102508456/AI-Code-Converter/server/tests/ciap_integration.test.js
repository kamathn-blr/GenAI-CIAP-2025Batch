/**
 * Comprehensive CIA-P Integration Test Suite
 * Tests:
 * 1. REST API Endpoints (JSON in/out, status codes)
 * 2. API Key Authentication (Generation, SHA-256 Hashing, Rejection of Invalid Keys)
 * 3. Webhooks (Registration, SSRF Filtering, HMAC-SHA256 Signatures, Delivery & Payload format)
 * 4. Security (Rate Limiting headers, Size limits, Input sanitization)
 */
require('dotenv').config();

const http = require('http');
const crypto = require('crypto');
const assert = require('node:assert/strict');
const { test, describe, before, after } = require('node:test');

const app = require('../index');
const authService = require('../services/auth.service');
const webhookService = require('../services/webhook.service');

let server;
let baseUrl;
let apiKey;

// Helper: Make HTTP requests to the test server
function api(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const method = options.method || 'GET';
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    let bodyData = null;
    if (options.body) {
      bodyData = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      headers['Content-Length'] = Buffer.byteLength(bodyData);
    }

    const req = http.request(
      url,
      {
        method,
        headers,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch (e) {
            json = raw;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        });
      }
    );

    req.on('error', reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`\n🚀 CIA-P Test Server listening on ${baseUrl}\n`);
      resolve();
    });
  });

  // Generate an API key for testing
  const keyRes = await authService.generateApiKey('CIAP Test Client');
  apiKey = keyRes.apiKey;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  console.log('\n🛑 CIA-P Test Server closed.\n');
});

// ====================================================================
// 1. REST API ENDPOINTS & FORMAT VERIFICATION
// ====================================================================
describe('1. REST API Endpoints & Formats', () => {
  test('GET /api/health returns 200 with system & service status', async () => {
    const res = await api('/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.health, 'Should contain health object');
    assert.ok(res.body.health.services.gemini, 'Should contain gemini service status');
    assert.ok(res.body.health.services.database, 'Should contain database service status');
    assert.ok(res.body.health.services.server.nodeVersion, 'Should report node version');
  });

  test('POST /api/convert returns 400 for empty body', async () => {
    const res = await api('/api/convert', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: {},
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'INVALID_INPUT');
  });

  test('POST /api/convert returns 400 when sourceLang equals targetLang', async () => {
    const res = await api('/api/convert', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { sourceCode: 'int x = 5;', sourceLang: 'java', targetLang: 'java' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'SAME_LANGUAGE');
  });

  test('POST /api/convert returns 400 for unsupported language', async () => {
    const res = await api('/api/convert', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { sourceCode: 'int x = 5;', sourceLang: 'java', targetLang: 'csharp' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'UNSUPPORTED_LANGUAGE');
  });

  test('POST /api/explain returns 400 when missing language or code', async () => {
    const res = await api('/api/explain', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { code: 'def foo(): pass' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'MISSING_LANGUAGE');
  });

  test('POST /api/optimize returns 400 when missing code', async () => {
    const res = await api('/api/optimize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { language: 'python' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'INVALID_INPUT');
  });

  test('GET /api/history returns JSON array and count', async () => {
    const res = await api('/api/history', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(typeof res.body.count === 'number');
    assert.ok(Array.isArray(res.body.history));
  });

  test('DELETE /api/history clears conversion records', async () => {
    const res = await api('/api/history', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.message, 'Conversion history cleared.');
  });

  test('Unknown route /api/not-found returns 404 JSON', async () => {
    const res = await api('/api/not-found');
    assert.strictEqual(res.status, 404);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'NOT_FOUND');
  });
});

// ====================================================================
// 2. API KEY AUTHENTICATION & HASHING VERIFICATION
// ====================================================================
describe('2. API Key Authentication & Hashing', () => {
  const config = require('../config');

  test('POST /api/auth/keys rejects unauthenticated request with 401', async () => {
    const res = await api('/api/auth/keys', {
      method: 'POST',
      body: { name: 'Unauthorized Client' },
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('GET /api/auth/keys rejects unauthenticated request with 401', async () => {
    const res = await api('/api/auth/keys');
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('POST /api/auth/keys and GET /api/auth/keys reject x-client-request: web-ui bypass without API key', async () => {
    const postRes = await api('/api/auth/keys', {
      method: 'POST',
      headers: { 'x-client-request': 'web-ui' },
      body: { name: 'Bypass Attempt' },
    });
    assert.strictEqual(postRes.status, 401);
    assert.strictEqual(postRes.body.code, 'AUTH_KEY_REQUIRED');

    const getRes = await api('/api/auth/keys', {
      headers: { 'x-client-request': 'web-ui' },
    });
    assert.strictEqual(getRes.status, 401);
    assert.strictEqual(getRes.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('DEFAULT_API_KEY authenticates successfully over HTTP', async () => {
    const res = await api('/api/auth/keys', {
      headers: { Authorization: `Bearer ${config.auth.defaultKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  test('POST /api/auth/keys generates unique acc_live_ key when authenticated', async () => {
    const res = await api('/api/auth/keys', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { name: 'External Client A' },
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.apiKey.startsWith('acc_live_'));
    assert.ok(res.body.keyId.startsWith('key_'));
    assert.strictEqual(res.body.name, 'External Client A');
  });

  test('GET /api/auth/keys lists key metadata without exposing secrets when authenticated', async () => {
    const res = await api('/api/auth/keys', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.keys));
    for (const k of res.body.keys) {
      assert.strictEqual(k.apiKey, undefined, 'Plaintext apiKey must never be listed');
      assert.strictEqual(k.keyHash, undefined, 'keyHash must never be exposed');
      assert.ok(k.id && k.name && k.createdAt);
    }
  });

  test('Rejects request with 401 when API key is missing (programmatic client)', async () => {
    const res = await api('/api/history');
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('Rejects request with 401 when API key is invalid', async () => {
    const res = await api('/api/history', {
      headers: { Authorization: 'Bearer acc_live_fake_invalid_key_12345' },
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'AUTH_KEY_INVALID');
  });

  test('Accepts valid API key passed in X-API-Key header', async () => {
    const res = await api('/api/history', {
      headers: { 'X-API-Key': apiKey },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  test('Rejects spoofable x-client-request: web-ui header without API key or session cookie', async () => {
    const res = await api('/api/history', {
      headers: { 'x-client-request': 'web-ui' },
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('Rejects Origin + sec-fetch-mode: cors bypass without API key or session cookie', async () => {
    const res = await api('/api/history', {
      headers: { Origin: 'http://localhost:5173', 'sec-fetch-mode': 'cors' },
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('GET /api/auth/session rejects missing or disallowed Origin with 403', async () => {
    const noOriginRes = await api('/api/auth/session');
    assert.strictEqual(noOriginRes.status, 403);
    assert.strictEqual(noOriginRes.body.code, 'FORBIDDEN_ORIGIN');

    const badOriginRes = await api('/api/auth/session', {
      headers: { Origin: 'https://evil-attacker.example.com' },
    });
    assert.strictEqual(badOriginRes.status, 403);
    assert.strictEqual(badOriginRes.body.code, 'FORBIDDEN_ORIGIN');
  });

  test('GET /api/auth/session issues signed HttpOnly cookie for allowlisted Origin and authenticates /api/history', async () => {
    const sessionRes = await api('/api/auth/session', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.strictEqual(sessionRes.status, 200);
    assert.strictEqual(sessionRes.body.success, true);

    const setCookie = sessionRes.headers['set-cookie'];
    assert.ok(setCookie && setCookie.length > 0, 'Should set acc_session cookie');
    const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
    assert.match(cookieStr, /acc_session=/);
    assert.match(cookieStr, /HttpOnly/i);
    assert.match(cookieStr, /SameSite=Strict/i);

    const cookiePair = cookieStr.split(';')[0];
    const historyRes = await api('/api/history', {
      headers: { Cookie: cookiePair },
    });
    assert.strictEqual(historyRes.status, 200);
    assert.strictEqual(historyRes.body.success, true);
  });

  test('Tampered acc_session cookie is rejected with 401', async () => {
    const res = await api('/api/history', {
      headers: { Cookie: 'acc_session=tampered.invalidsignature' },
    });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.code, 'AUTH_KEY_REQUIRED');
  });

  test('SHA-256 Hashing Verification: Key is hashed deterministically with salt', () => {
    const rawKey = 'acc_live_test_hash_sample_key';
    const hash1 = authService.hashKey(rawKey);
    const hash2 = authService.hashKey(rawKey);
    assert.strictEqual(hash1, hash2, 'Hash must be deterministic');
    assert.strictEqual(hash1.length, 64, 'SHA-256 hex digest must be 64 characters');
    assert.notStrictEqual(hash1, rawKey, 'Hash must not equal raw key');
  });
});

// ====================================================================
// 3. WEBHOOKS & HMAC SIGNATURE VERIFICATION
// ====================================================================
describe('3. Webhooks & HMAC Signatures', () => {
  test('POST /api/webhooks/register accepts public HTTPS URL', async () => {
    const origDns = webhookService.dnsLookup;
    webhookService.dnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    try {
      const res = await api('/api/webhooks/register', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: {
          url: 'https://example-service.com/api/webhook',
          secret: 'custom_signing_secret_key_123',
        },
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.webhook.id.startsWith('wh_'));
      assert.strictEqual(res.body.webhook.url, 'https://example-service.com/api/webhook');
      assert.strictEqual(res.body.webhook.secret, 'custom_signing_secret_key_123');
    } finally {
      webhookService.dnsLookup = origDns;
    }
  });

  test('POST /api/webhooks/register blocks localhost SSRF destination', async () => {
    const res = await api('/api/webhooks/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { url: 'http://localhost:8080/callback' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.error, /localhost|loopback/i);
  });

  test('POST /api/webhooks/register blocks 127.0.0.1 SSRF destination', async () => {
    const res = await api('/api/webhooks/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { url: 'http://127.0.0.1:9000/callback' },
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /localhost|loopback/i);
  });

  test('POST /api/webhooks/register blocks private IP 192.168.1.1', async () => {
    const res = await api('/api/webhooks/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { url: 'http://192.168.1.1/callback' },
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /private IP/i);
  });

  test('POST /api/webhooks/register blocks cloud metadata 169.254.169.254', async () => {
    const res = await api('/api/webhooks/register', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { url: 'http://169.254.169.254/latest/meta-data' },
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Link-local|not permitted/i);
  });

  test('GET /api/webhooks lists registered webhooks', async () => {
    const res = await api('/api/webhooks', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.webhooks));
    assert.ok(res.body.count >= 1);
  });

  test('HMAC-SHA256 signature calculation matches crypto verification', () => {
    const payload = JSON.stringify({
      event: 'conversion.completed',
      conversionId: 'conv_12345',
      status: 'completed',
      timestamp: '2026-11-19T00:00:00.000Z',
    });
    const secret = 'test_secret_abc123';
    const computedSig = webhookService.createSignature(payload, secret);

    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    assert.strictEqual(computedSig, expectedSig);
    assert.strictEqual(computedSig.length, 64);
  });

  test('Real Webhook Delivery Test: Dispatches payload with signature and headers', async () => {
    // Spin up a temporary mock webhook receiver server
    let receivedPayload = null;
    let receivedHeaders = null;

    const mockReceiver = http.createServer((req, res) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => {
        receivedPayload = JSON.parse(data);
        receivedHeaders = req.headers;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ received: true }));
      });
    });

    await new Promise((resolve) => mockReceiver.listen(0, '127.0.0.1', resolve));
    const receiverPort = mockReceiver.address().port;
    const receiverUrl = `http://127.0.0.1:${receiverPort}/webhook-target`;

    // To test loopback HTTP delivery safely, register mock target directly and allow only this mock URL in this test
    const webhookSecret = 'receiver_test_secret_999';
    webhookService.webhooks.set('test_receiver', {
      id: 'test_receiver',
      url: receiverUrl,
      secret: webhookSecret,
      eventTypes: ['conversion.completed'],
      active: true,
    });

    const origValidateUrlSafety = webhookService.validateUrlSafety.bind(webhookService);
    webhookService.validateUrlSafety = async (u) =>
      u === receiverUrl
        ? { safe: true, resolvedIp: '127.0.0.1', family: 4, resolvedIps: ['127.0.0.1'] }
        : origValidateUrlSafety(u);

    try {
      // Trigger webhook event (must await all deliveries before returning)
      const dispatchResult = await webhookService.triggerWebhook('conversion.completed', {
        conversionId: 'conv_ciap_test_99',
        status: 'completed',
        sourceLang: 'java',
        targetLang: 'python',
        charCount: 150,
        success: true,
      });

      assert.ok(dispatchResult.dispatched >= 1, 'Should report dispatched count');
      assert.ok(dispatchResult.succeeded >= 1, 'Should report succeeded count after awaiting delivery');

      // Verify mock receiver got the delivery immediately without extra sleep
      assert.ok(receivedPayload, 'Receiver should receive webhook payload');
      assert.strictEqual(receivedPayload.event, 'conversion.completed');
      assert.strictEqual(receivedPayload.conversionId, 'conv_ciap_test_99');
      assert.strictEqual(receivedPayload.status, 'completed');
      assert.ok(receivedPayload.timestamp, 'Payload must have ISO timestamp');
      assert.strictEqual(receivedPayload.data.sourceLang, 'java');

      // Verify HMAC-SHA256 signature header
      const receivedSigHeader = receivedHeaders['x-webhook-signature'];
      assert.ok(receivedSigHeader && receivedSigHeader.startsWith('sha256='));
      const sigValue = receivedSigHeader.replace('sha256=', '');

      // Recompute signature from raw stringified payload
      const expectedSig = crypto
        .createHmac('sha256', webhookSecret)
        .update(JSON.stringify(receivedPayload))
        .digest('hex');
      assert.strictEqual(sigValue, expectedSig, 'Signature header must match payload HMAC');
    } finally {
      webhookService.validateUrlSafety = origValidateUrlSafety;
      webhookService.webhooks.delete('test_receiver');
      await new Promise((resolve) => mockReceiver.close(resolve));
    }
  });

  test('GET /api/webhooks/logs returns delivery logs history', async () => {
    const res = await api('/api/webhooks/logs', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.logs));
  });
});

// ====================================================================
// 4. SECURITY & LIMITS VERIFICATION
// ====================================================================
describe('4. Security & Protection', () => {
  test('Oversized request payload (>250KB limit) is rejected', async () => {
    // Generate a payload exceeding 250KB body parser limit
    const hugeCode = 'x'.repeat(260 * 1024);
    const res = await api('/api/convert', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { sourceCode: hugeCode, sourceLang: 'java', targetLang: 'python' },
    });
    assert.ok(res.status === 413 || res.status === 400 || res.status === 500, `Expected 413 Payload Too Large, got ${res.status}`);
  });

  test('Code length > 50,000 characters is rejected with 400 CODE_TOO_LARGE', async () => {
    const bigCode = 'a'.repeat(50005);
    const res = await api('/api/convert', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { sourceCode: bigCode, sourceLang: 'java', targetLang: 'python' },
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'CODE_TOO_LARGE');
  });

  test('Security response headers include Helmet security headers', async () => {
    const res = await api('/api/health');
    assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(res.headers['x-dns-prefetch-control'], 'off');
    assert.strictEqual(res.headers['x-frame-options'], 'SAMEORIGIN');
  });

  test('Rate limiting headers are returned on API requests', async () => {
    const res = await api('/api/health');
    assert.ok(res.headers['ratelimit-limit'] || res.headers['x-ratelimit-limit'], 'Rate limit header should be present');
  });

  test('Express trust proxy is configured for Vercel and rate limiting works with X-Forwarded-For', async () => {
    assert.strictEqual(app.get('trust proxy'), 1);
    const res = await api('/api/health', {
      headers: { 'X-Forwarded-For': '203.0.113.42' },
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers['ratelimit-limit'] || res.headers['x-ratelimit-limit']);
  });

  test('CORS blocks disallowed origins and allows explicit allowlist with credentials', async () => {
    const blockedRes = await api('/api/health', {
      headers: { Origin: 'https://malicious.example.com' },
    });
    assert.strictEqual(blockedRes.headers['access-control-allow-origin'], undefined);
    assert.strictEqual(blockedRes.headers['access-control-allow-credentials'], undefined);

    const allowedRes = await api('/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.strictEqual(allowedRes.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.strictEqual(allowedRes.headers['access-control-allow-credentials'], 'true');
  });
});
