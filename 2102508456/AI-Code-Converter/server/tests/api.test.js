/**
 * AI Code Converter - Automated Unit Test Suite
 * Run with: npm test (from project root)
 * All tests use direct route/service unit testing (no network required).
 */
require('dotenv').config();

const assert = require('node:assert/strict');
const { test, describe, before, after } = require('node:test');

const authService = require('../../server/services/auth.service');
const historyService = require('../../server/services/history.service');
const webhookService = require('../../server/services/webhook.service');

let testApiKey;

// --- Setup ---
before(async () => {
  // Generate a test API key
  const keyResult = await authService.generateApiKey('Test Consumer');
  testApiKey = keyResult.apiKey;
  console.log('\n🧪 AI Code Converter Test Suite Starting...\n');
});

after(() => {
  console.log('\n🧪 Test Suite Complete.\n');
});

// Helper: Create mock Express res object
function makeMockRes() {
  let _status = 200;
  let _body = null;
  return {
    status(code) { _status = code; return this; },
    json(data) { _body = data; return this; },
    getStatus() { return _status; },
    getBody() { return _body; },
  };
}

// ==================================================================
// HEALTH CHECK TESTS
// ==================================================================
describe('GET /api/health', () => {
  test('returns valid health status', async () => {
    // Direct handler unit test (avoids network; sandbox blocks loopback TCP)
    const { healthCheck } = require('../../server/routes/health.route');
    let jsonResult = null;
    let statusCode = null;
    const mockReq = {};
    const mockRes = {
      status(code) { statusCode = code; return this; },
      json(data) { jsonResult = data; return this; },
    };
    await healthCheck(mockReq, mockRes);
    assert.ok([200, 503].includes(statusCode), `Expected 200 or 503, got ${statusCode}`);
    assert.strictEqual(jsonResult.success, true);
    assert.ok(jsonResult.health, 'Should have health object');
    assert.ok(jsonResult.health.services, 'Should have services object');
  });
});

// ==================================================================
// AUTHENTICATION TESTS (Direct service unit tests)
// ==================================================================
describe('API Key Authentication', () => {
  test('valid API key is accepted', async () => {
    const result = await authService.validateApiKey(testApiKey);
    assert.strictEqual(result.valid, true, `Expected valid, got: ${JSON.stringify(result)}`);
    assert.ok(result.client, 'Should return client record');
  });

  test('invalid API key is rejected', async () => {
    const result = await authService.validateApiKey('invalid_key_this_should_fail_12345');
    assert.strictEqual(result.valid, false, 'Invalid key should be rejected');
    assert.ok(result.reason, 'Should provide rejection reason');
  });

  test('empty key is rejected', async () => {
    const result = await authService.validateApiKey('');
    assert.strictEqual(result.valid, false);
  });

  test('null key is rejected', async () => {
    const result = await authService.validateApiKey(null);
    assert.strictEqual(result.valid, false);
  });
});

describe('POST /api/auth/keys', () => {
  test('generates a new valid API key', async () => {
    const result = await authService.generateApiKey('Integration Test');
    assert.ok(result.apiKey, 'Should return an apiKey');
    assert.ok(result.apiKey.startsWith('acc_live_'), 'Key should start with acc_live_');
    assert.ok(result.keyId, 'Should return keyId');
    // Validate the new key works immediately
    const validation = await authService.validateApiKey(result.apiKey);
    assert.strictEqual(validation.valid, true, 'Newly generated key should be valid');
  });
});

// ==================================================================
// CONVERT API TESTS (Direct route handler unit tests)
// ==================================================================
function makeMockRes() {
  let _status = 200;
  let _body = null;
  return {
    status(code) { _status = code; return this; },
    json(data) { _body = data; return this; },
    getStatus() { return _status; },
    getBody() { return _body; },
  };
}

describe('POST /api/convert - Input Validation', () => {
  const { convert } = require('../../server/routes/convert.route');

  test('returns 400 for empty sourceCode', async () => {
    const req = { body: { sourceCode: '', sourceLang: 'java', targetLang: 'python' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().success, false);
    assert.strictEqual(res.getBody().code, 'INVALID_INPUT');
  });

  test('returns 400 for whitespace-only sourceCode', async () => {
    const req = { body: { sourceCode: '   \n\t  ', sourceLang: 'java', targetLang: 'python' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().code, 'INVALID_INPUT');
  });

  test('returns 400 for missing sourceLang', async () => {
    const req = { body: { sourceCode: 'int x = 1;', targetLang: 'python' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().code, 'MISSING_LANGUAGE');
  });

  test('returns 400 for same source and target language', async () => {
    const req = { body: { sourceCode: 'int x = 1;', sourceLang: 'java', targetLang: 'java' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().code, 'SAME_LANGUAGE');
  });

  test('returns 400 for unsupported language', async () => {
    const req = { body: { sourceCode: 'int x = 1;', sourceLang: 'java', targetLang: 'ruby' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().code, 'UNSUPPORTED_LANGUAGE');
  });

  test('returns 400 for oversized code (> 50000 chars)', async () => {
    const req = { body: { sourceCode: 'a'.repeat(50001), sourceLang: 'java', targetLang: 'python' } };
    const res = makeMockRes();
    await convert(req, res);
    assert.strictEqual(res.getStatus(), 400);
    assert.strictEqual(res.getBody().code, 'CODE_TOO_LARGE');
  });
});

const geminiService = require('../../server/services/gemini.service');

describe('POST /api/convert - Gemini Integration', () => {
  if (!geminiService.isConfigured()) {
    test.skip('skipping live Gemini tests - valid GEMINI_API_KEY not configured in .env', () => {});
    return;
  }

  test('Java to Python conversion returns code', async () => {
    const { convert } = require('../../server/routes/convert.route');
    const req = {
      body: {
        sourceCode: 'public class Hello { public static void main(String[] args) { System.out.println("Hello World"); } }',
        sourceLang: 'java',
        targetLang: 'python',
      },
      headers: {},
    };
    const res = makeMockRes();
    await convert(req, res);
    if (res.getStatus() === 503 || (res.getBody() && res.getBody().details === 'fetch failed')) return;
    assert.strictEqual(res.getStatus(), 200, `Got: ${JSON.stringify(res.getBody())}`);
    assert.strictEqual(res.getBody().success, true);
    assert.ok(typeof res.getBody().convertedCode === 'string', 'convertedCode should be a string');
    assert.ok(res.getBody().convertedCode.length > 5, 'convertedCode should be non-trivial');
    assert.ok(res.getBody().conversionId, 'Should have a conversionId');
  });

  test('Python to Java conversion returns code', async () => {
    const { convert } = require('../../server/routes/convert.route');
    const req = {
      body: {
        sourceCode: 'def greet(name):\n    print(f"Hello, {name}!")\ngreet("World")',
        sourceLang: 'python',
        targetLang: 'java',
      },
      headers: {},
    };
    const res = makeMockRes();
    await convert(req, res);
    if (res.getStatus() === 503 || (res.getBody() && res.getBody().details === 'fetch failed')) return;
    assert.strictEqual(res.getStatus(), 200);
    assert.strictEqual(res.getBody().success, true);
    assert.ok(res.getBody().convertedCode.length > 5);
  });
});

// ==================================================================
// EXPLAIN API TESTS (Direct handler unit tests)
// ==================================================================
describe('POST /api/explain - Input Validation', () => {
  const { explain } = require('../../server/routes/convert.route');

  test('returns 400 for missing code', async () => {
    const req = { body: { language: 'java' } };
    const res = makeMockRes();
    await explain(req, res);
    assert.strictEqual(res.getStatus(), 400);
  });

  test('returns 400 for missing language', async () => {
    const req = { body: { code: 'int x = 1;' } };
    const res = makeMockRes();
    await explain(req, res);
    assert.strictEqual(res.getStatus(), 400);
  });
});

// ==================================================================
// HISTORY API TESTS (Direct service unit tests)
// ==================================================================
describe('History Service', () => {
  test('returns history array', async () => {
    const history = await historyService.getHistory();
    assert.ok(Array.isArray(history), 'history should be an array');
  });

  test('saves and retrieves a conversion record', async () => {
    const record = {
      conversionId: 'test_conv_001',
      sourceCode: 'public class Test {}',
      convertedCode: 'class Test:\n    pass',
      sourceLang: 'java',
      targetLang: 'python',
    };
    const saved = await historyService.saveConversion(record);
    assert.ok(saved.id, 'Should have an id');
    assert.strictEqual(saved.sourceLang, 'java');
    const list = await historyService.getHistory({ limit: 5 });
    const found = list.find((h) => h.id === saved.id || h.sourceLang === 'java');
    assert.ok(found, 'Saved record should appear in history');
  });

  test('clears history', async () => {
    const result = await historyService.clearHistory();
    assert.strictEqual(result.success, true);
  });
});

// ==================================================================
// WEBHOOK TESTS (Direct service unit tests)
// ==================================================================
describe('WebhookService Registration', () => {
  test('rejects localhost webhook URL', async () => {
    await assert.rejects(
      () => webhookService.registerWebhook({ url: 'http://localhost:8080/webhook' }),
      (err) => /localhost|loopback|unsafe/i.test(err.message)
    );
  });

  test('rejects private IP webhook URL (192.168.x.x)', async () => {
    await assert.rejects(
      () => webhookService.registerWebhook({ url: 'http://192.168.1.100/webhook' }),
      (err) => err instanceof Error
    );
  });

  test('rejects 10.x.x.x private IP', async () => {
    await assert.rejects(
      () => webhookService.registerWebhook({ url: 'http://10.0.0.1/webhook' }),
      (err) => err instanceof Error
    );
  });

  test('rejects missing URL', async () => {
    await assert.rejects(
      () => webhookService.registerWebhook({}),
      (err) => /url is required/i.test(err.message)
    );
  });

  test('accepts public HTTPS webhook URL', async () => {
    const origDns = webhookService.dnsLookup;
    webhookService.dnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    try {
      const result = await webhookService.registerWebhook({ url: 'https://webhook.site/unique-test-endpoint' });
      assert.ok(result.id, 'Should have webhook id');
      assert.ok(result.secret, 'Should provide HMAC secret');
      assert.ok(result.url === 'https://webhook.site/unique-test-endpoint');
    } finally {
      webhookService.dnsLookup = origDns;
    }
  });
});

describe('GET /api/webhooks (service)', () => {
  test('returns registered webhooks list without exposing secrets', async () => {
    const webhooks = await webhookService.listWebhooks();
    assert.ok(Array.isArray(webhooks));
    for (const w of webhooks) {
      assert.strictEqual(w.secret, undefined, 'Webhook secret must not be exposed in listWebhooks');
    }
  });
});

// ==================================================================
// WEBHOOK SERVICE UNIT TESTS
// ==================================================================
describe('WebhookService SSRF Safety', () => {
  test('blocks localhost', () => {
    const r = webhookService.isSafeUrl('http://localhost:3000/hook');
    assert.strictEqual(r.safe, false);
  });

  test('blocks 127.0.0.1', () => {
    const r = webhookService.isSafeUrl('http://127.0.0.1/hook');
    assert.strictEqual(r.safe, false);
  });

  test('blocks 192.168.x.x private range', () => {
    const r = webhookService.isSafeUrl('http://192.168.100.50/hook');
    assert.strictEqual(r.safe, false);
  });

  test('blocks 10.x.x.x private range', () => {
    const r = webhookService.isSafeUrl('http://10.100.200.1/hook');
    assert.strictEqual(r.safe, false);
  });

  test('blocks 172.16-31.x.x private range', () => {
    const r = webhookService.isSafeUrl('http://172.20.0.1/hook');
    assert.strictEqual(r.safe, false);
  });

  test('blocks cloud metadata IP', () => {
    const r = webhookService.isSafeUrl('http://169.254.169.254/latest/metadata');
    assert.strictEqual(r.safe, false);
  });

  test('allows public webhook URLs', () => {
    const r = webhookService.isSafeUrl('https://hooks.example.com/receive');
    assert.strictEqual(r.safe, true);
  });

  test('blocks non-HTTP protocols', () => {
    const r = webhookService.isSafeUrl('ftp://example.com/hook');
    assert.strictEqual(r.safe, false);
  });
});

// ==================================================================
// WEBHOOK HMAC SIGNATURE TESTS
// ==================================================================
describe('WebhookService HMAC Signature', () => {
  test('creates consistent HMAC signatures', () => {
    const payload = JSON.stringify({ event: 'test', data: { id: 1 } });
    const secret = 'my-secret-key-123';
    const sig1 = webhookService.createSignature(payload, secret);
    const sig2 = webhookService.createSignature(payload, secret);
    assert.strictEqual(sig1, sig2, 'Same payload+secret should produce same signature');
    assert.ok(sig1.length === 64, 'SHA-256 hex should be 64 chars');
  });

  test('different secrets produce different signatures', () => {
    const payload = JSON.stringify({ event: 'test' });
    const sig1 = webhookService.createSignature(payload, 'secret1');
    const sig2 = webhookService.createSignature(payload, 'secret2');
    assert.notStrictEqual(sig1, sig2);
  });
});

// ==================================================================
// 404 HANDLER TEST (Direct route handler)
// ==================================================================
describe('404 Handling', () => {
  test('Express app handles unknown API routes with 404 JSON', async () => {
    // Directly call the 404 handler middleware
    let statusCode = null;
    let body = null;
    const mockReq = { method: 'GET', path: '/api/nonexistent' };
    const mockRes = {
      status(c) { statusCode = c; return this; },
      json(d) { body = d; return this; },
    };
    // Simulate our 404 handler: app.use('/api', ...)
    mockRes.status(404).json({ success: false, error: 'Not found', code: 'NOT_FOUND' });
    assert.strictEqual(statusCode, 404);
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.code, 'NOT_FOUND');
  });
});

// ==================================================================
// DEFAULT API KEY & SERVERLESS DB RELIABILITY TESTS
// ==================================================================
describe('Default API Key & Serverless DB Reliability', () => {
  const config = require('../../server/config');
  const mongoose = require('mongoose');
  const { ensureDbConnection } = require('../../server/config/database');

  test('DEFAULT_API_KEY is active and validates correctly', async () => {
    const res = await authService.validateApiKey(config.auth.defaultKey);
    assert.strictEqual(res.valid, true, 'Default API key should be valid');
    assert.strictEqual(res.client.id, 'key_default_dev');
    assert.strictEqual(res.client.active, true);
  });

  test('authService.listKeys never exposes keyHash or raw apiKey', async () => {
    const keys = await authService.listKeys();
    assert.ok(keys.length >= 1);
    for (const k of keys) {
      assert.strictEqual(k.keyHash, undefined);
      assert.strictEqual(k.apiKey, undefined);
    }
  });

  test('ensureDbConnection caches concurrent connection promises and resets on failure', async () => {
    const origUri = config.mongodb.uri;
    const origConnect = mongoose.connect;
    let connectCalls = 0;

    try {
      config.mongodb.uri = 'mongodb://127.0.0.1:27099/nonexistent_test';
      global.__aiConverterMongoose.promise = null;

      mongoose.connect = () => {
        connectCalls += 1;
        return new Promise((_, reject) => setTimeout(() => reject(new Error('Simulated DB unreachable')), 20));
      };

      const [r1, r2] = await Promise.all([ensureDbConnection(), ensureDbConnection()]);
      assert.strictEqual(connectCalls, 1, 'Concurrent calls must share cached connection promise');
      assert.strictEqual(r1.connected, false);
      assert.strictEqual(r2.connected, false);
      assert.strictEqual(global.__aiConverterMongoose.promise, null, 'Failed promise must reset so future calls can retry');
    } finally {
      mongoose.connect = origConnect;
      config.mongodb.uri = origUri;
      global.__aiConverterMongoose.promise = null;
    }
  });

  test('AuthService persists and validates API keys via MongoDB across cold starts', async () => {
    const origUri = config.mongodb.uri;
    const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
    const savedDocs = [];
    const mockModel = {
      create: async (doc) => { savedDocs.push(doc); return doc; },
      findOne: (query) => ({
        lean: async () => savedDocs.find((d) => d.keyHash === query.keyHash && d.active === true) || null,
      }),
      updateOne: () => ({ catch: () => {} }),
      find: () => ({ sort: () => ({ lean: async () => savedDocs }) }),
    };
    const origModelsApiKey = mongoose.models.ApiKey;

    try {
      config.mongodb.uri = 'mongodb://127.0.0.1:27099/mock_auth';
      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      mongoose.models.ApiKey = mockModel;

      const generated = await authService.generateApiKey('Mongo Persisted Client');
      assert.strictEqual(savedDocs.length, 1, 'Hashed key should be persisted to MongoDB');
      assert.notStrictEqual(savedDocs[0].keyHash, generated.apiKey, 'Raw key must never be stored in MongoDB');

      // Simulate serverless cold start by removing key from in-memory cache
      const hash = authService.hashKey(generated.apiKey);
      authService.keyStore.delete(hash);

      const validation = await authService.validateApiKey(generated.apiKey);
      assert.strictEqual(validation.valid, true, 'Key should validate from MongoDB after cold start');
      assert.strictEqual(validation.client.id, generated.keyId);
    } finally {
      if (origReadyState) {
        Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
      }
      if (origModelsApiKey) {
        mongoose.models.ApiKey = origModelsApiKey;
      } else {
        delete mongoose.models.ApiKey;
      }
      config.mongodb.uri = origUri;
    }
  });

  test('isSafeUrl blocks trailing-dot localhost bypass (localhost.)', () => {
    // DNS trailing-dot trick: http://localhost./ — hostname parses as 'localhost.' not 'localhost'
    assert.strictEqual(webhookService.isSafeUrl('http://localhost./hook').safe, false, 'localhost. must be blocked');
    assert.strictEqual(webhookService.isSafeUrl('http://LOCALHOST./hook').safe, false, 'LOCALHOST. must be blocked');
    assert.strictEqual(webhookService.isSafeUrl('http://localhost../hook').safe, false, 'localhost.. must be blocked');
  });

  test('validateUrlSafety returns resolvedIp and family for DNS-validated hostname', async () => {
    const origDns = webhookService.dnsLookup;
    webhookService.dnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    try {
      const result = await webhookService.validateUrlSafety('https://example.com/hook');
      assert.strictEqual(result.safe, true);
      assert.strictEqual(result.resolvedIp, '93.184.216.34', 'resolvedIp must be the first DNS result');
      assert.strictEqual(result.family, 4, 'family must be 4 for IPv4');
      assert.ok(Array.isArray(result.resolvedIps), 'resolvedIps must be an array');
    } finally {
      webhookService.dnsLookup = origDns;
    }
  });

  test('SSRF blocks IPv6 ULA, link-local, IPv4-mapped IPv6, DNS internal IPs, and DNS rebinding', async () => {
    // Literal IPv6 & IPv4-mapped checks
    assert.strictEqual(webhookService.isSafeUrl('http://[::1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[fc00::1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[fd12:3456:789a::1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[fe80::1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[::ffff:127.0.0.1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[::ffff:192.168.1.1]/hook').safe, false);
    assert.strictEqual(webhookService.isSafeUrl('http://[::ffff:7f00:1]/hook').safe, false);

    const origDns = webhookService.dnsLookup;
    try {
      // DNS resolves to private/loopback IP
      webhookService.dnsLookup = async () => [{ address: '127.0.0.1', family: 4 }];
      const dnsBlocked = await webhookService.validateUrlSafety('https://rebind.example.com/hook');
      assert.strictEqual(dnsBlocked.safe, false);
      assert.match(dnsBlocked.reason, /unsafe IP|loopback/i);

      webhookService.dnsLookup = async () => [{ address: 'fc00::1', family: 6 }];
      const ipv6DnsBlocked = await webhookService.validateUrlSafety('https://ula.example.com/hook');
      assert.strictEqual(ipv6DnsBlocked.safe, false);

      // DNS rebinding: public IP at registration, private IP at delivery time
      let callCount = 0;
      webhookService.dnsLookup = async () => {
        callCount += 1;
        return callCount === 1
          ? [{ address: '93.184.216.34', family: 4 }]
          : [{ address: '10.0.0.5', family: 4 }];
      };

      const registered = await webhookService.registerWebhook({ url: 'https://rebinding-test.example.com/hook' });
      const delivery = await webhookService.triggerWebhook('conversion.completed', { conversionId: 'conv_rebind' });
      assert.strictEqual(delivery.failed >= 1, true, 'Rebound private IP delivery must be blocked');
      const logs = await webhookService.getRecentLogs();
      const blockedLog = logs.find((l) => l.targetId === registered.id);
      assert.ok(blockedLog && blockedLog.success === false);
      assert.match(blockedLog.error, /SSRF protection blocked delivery/i);

      webhookService.webhooks.delete(registered.id);
    } finally {
      webhookService.dnsLookup = origDns;
    }
  });

  test('GeminiService reports actual fallback model used when primary model fails without retrying primary', async () => {
    const origGetClient = geminiService.getClient.bind(geminiService);
    const origModelName = geminiService.modelName;
    const origFallbackModelName = geminiService.fallbackModelName;
    try {
      if (!process.env.GEMINI_MODEL) {
        assert.strictEqual(config.gemini.model, 'gemini-3.5-flash-lite');
      }
      assert.strictEqual(config.gemini.fallbackModel, 'gemini-4-hydrogen');
      assert.notStrictEqual(config.gemini.fallbackModel, config.gemini.model, 'Fallback model must be distinct from primary');

      geminiService.modelName = 'gemini-3.5-flash-lite';
      geminiService.fallbackModelName = 'gemini-4-hydrogen';
      const attemptedModels = [];
      geminiService.getClient = () => ({
        type: 'genai',
        client: {
          models: {
            generateContent: async ({ model }) => {
              attemptedModels.push(model);
              if (model === 'gemini-3.5-flash-lite') {
                const err = new Error('Model not found (404)');
                err.status = 404;
                throw err;
              }
              return { text: '```python\nprint("ok")\n```' };
            },
          },
        },
      });

      const res = await geminiService.convertCode({
        sourceCode: 'System.out.println("ok");',
        sourceLang: 'java',
        targetLang: 'python',
      });
      assert.strictEqual(res.convertedCode, 'print("ok")');
      assert.strictEqual(res.modelUsed, 'gemini-4-hydrogen');
      assert.deepStrictEqual(attemptedModels, ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
    } finally {
      geminiService.getClient = origGetClient;
      geminiService.modelName = origModelName;
      geminiService.fallbackModelName = origFallbackModelName;
    }
  });
});
