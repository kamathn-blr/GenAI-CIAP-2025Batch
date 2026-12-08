import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';

const testDbPath = path.join(os.tmpdir(), `epce-test-${Date.now()}.db`);
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = testDbPath;
process.env.GEMINI_API_KEY = '';
process.env.WEBHOOK_TIMEOUT_MS = '1500';
process.env.WEBHOOK_MAX_RETRIES = '2';

const { createApp } = await import('../src/app.js');
const { closeDb, getDb } = await import('../src/db/database.js');
const { generateApiKeyRecord, revokeApiKeyRecord } = await import('../src/middleware/auth.js');
const { calculateEstimateTotals } = await import('../src/services/costCalculator.js');
const { withGeminiResilience } = await import('../src/services/geminiService.js');
const { webhookRegisterSchema, webhookTestSchema } = await import('../src/utils/validators.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
let apiKey;
let revokedKey;
let webhookServer;
let webhookBaseUrl;
let receivedWebhooks = [];

before(async () => {
  getDb();
  const created = generateApiKeyRecord('Test Suite Key');
  apiKey = created.apiKey;
  const toRevoke = generateApiKeyRecord('Revoked Test Key');
  revokedKey = toRevoke.apiKey;
  revokeApiKeyRecord(toRevoke.id);

  // Start ephemeral local webhook receiver
  webhookServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      receivedWebhooks.push({
        headers: req.headers,
        body: JSON.parse(body || '{}'),
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ received: true }));
    });
  });

  await new Promise((resolve) => {
    webhookServer.listen(0, '127.0.0.1', () => {
      const addr = webhookServer.address();
      webhookBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (webhookServer) {
    await new Promise((resolve) => webhookServer.close(resolve));
  }
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${testDbPath}${suffix}`)) {
      fs.unlinkSync(`${testDbPath}${suffix}`);
    }
  }
});

describe('Cost Calculator Unit Tests', () => {
  it('computes component totals, contingency, and budget utilization accurately', () => {
    const result = calculateEstimateTotals(
      {
        projectOverview: 'Test build',
        components: [
          {
            category: 'Microcontrollers & SBCs',
            name: 'ESP32 DevKit V1',
            quantity: 2,
            estimatedUnitPriceInr: 420,
            purpose: 'Controller',
            alternatives: ['ESP8266'],
          },
          {
            category: 'Sensors & Modules',
            name: 'DHT22 Sensor',
            quantity: 3,
            estimatedUnitPriceInr: 240,
            purpose: 'Sensing',
            alternatives: [],
          },
        ],
        toolsAndMaterials: [
          {
            name: 'Breadboard',
            quantity: 1,
            estimatedUnitPriceInr: 180,
            purpose: 'Prototyping',
          },
        ],
        estimatedDevelopmentCostInr: 500,
        contingencyPercentage: 10,
      },
      3000
    );

    // Components: 2*420 + 3*240 = 840 + 720 = 1560
    // Tools: 180, Dev: 500 -> Base: 2240
    // Contingency 10%: 224 -> Final: 2464
    assert.equal(result.costSummary.componentsSubtotalInr, 1560);
    assert.equal(result.costSummary.toolsSubtotalInr, 180);
    assert.equal(result.costSummary.baseSubtotalInr, 2240);
    assert.equal(result.costSummary.contingencyCostInr, 224);
    assert.equal(result.costSummary.finalEstimatedCostInr, 2464);
    assert.equal(result.budgetComparison.withinBudget, true);
    assert.equal(result.budgetComparison.differenceInr, 536);
    assert.equal(result.components[0].catalogueMatched, true);
  });
});

describe('Health & Catalogue Endpoints', () => {
  it('GET /api/health returns healthy status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'healthy');
    assert.equal(res.body.checks.database, 'ok');
    assert.equal(res.body.checks.geminiConfigured, false);
  });

  it('GET /api/catalogue filters by domain', async () => {
    const res = await request(app).get('/api/catalogue?domain=IoT');
    assert.equal(res.status, 200);
    assert.ok(res.body.count > 0);
    assert.ok(res.body.data.every((item) => item.domains.includes('IoT')));
  });
});

describe('API Key Authentication', () => {
  it('rejects requests without Authorization header', async () => {
    const res = await request(app).get('/api/projects');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  it('rejects requests with invalid Bearer API key', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', 'Bearer epce_live_fake_invalid_key');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_API_KEY');
  });

  it('rejects revoked API keys', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${revokedKey}`);
    assert.equal(res.status, 401);
  });

  it('accepts valid Bearer API key', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${apiKey}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('does not allow an API key to create another API key', async () => {
    const res = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({ name: 'Should Not Be Created' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'KEYS_REQUIRE_WEB_SESSION');
  });
});

describe('Gemini resilience and webhook URL safety', () => {
  it('rejects localhost and private-network webhook URLs', () => {
    const previousNodeEnv = env.nodeEnv;
    env.nodeEnv = 'production';
    try {
      assert.throws(
        () => webhookRegisterSchema.parse({ url: 'https://localhost:8080/hook' }),
        /Webhook URL/
      );
      assert.throws(
        () => webhookTestSchema.parse({ url: 'https://192.168.1.20/hook' }),
        /Webhook URL/
      );
    } finally {
      env.nodeEnv = previousNodeEnv;
    }
  });

  it('retries the primary model and falls back after repeated transient failures', async () => {
    const calls = [];
    let primaryAttempts = 0;
    const result = await withGeminiResilience(
      async (model) => {
        calls.push(model);
        if (model === 'primary') {
          primaryAttempts += 1;
          const error = new Error('temporarily unavailable');
          error.status = 503;
          throw error;
        }
        return { ok: true };
      },
      {
        model: 'primary',
        fallbackModel: 'fallback',
        timeoutMs: 100,
        sleep: async () => {},
      }
    );

    assert.deepEqual(result, { ok: true });
    assert.equal(primaryAttempts, 3);
    assert.deepEqual(calls, ['primary', 'primary', 'primary', 'fallback']);
  });
});

describe('Validation & Gemini Config Guard', () => {
  it('rejects invalid /api/estimate form input with 400', async () => {
    const res = await request(app)
      .post('/api/estimate')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({ projectName: 'A', budgetInr: 10 });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('returns explicit 503 GEMINI_NOT_CONFIGURED when GEMINI_API_KEY is missing', async () => {
    const res = await request(app)
      .post('/api/estimate')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({
        projectName: 'Smart Energy Monitor',
        projectDescription: 'Monitors AC wattage using ESP32 and PZEM-004T.',
        domain: 'IoT',
        complexity: 'Intermediate',
        budgetInr: 5000,
        requirements: 'ESP32, PZEM-004T, OLED',
        expectedFeatures: 'Live wattage telemetry',
      });
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'GEMINI_NOT_CONFIGURED');
  });
});

describe('Project Persistence CRUD & Recalculation', () => {
  let savedProjectId;

  it('POST /api/projects saves project and calculates totals', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({
        projectName: 'Autonomous Rover',
        projectDescription: 'Obstacle avoiding 4WD rover with ultrasonic sensor.',
        domain: 'Robotics',
        complexity: 'Beginner',
        budgetInr: 4000,
        requirements: 'Arduino Uno, HC-SR04, L298N',
        expectedFeatures: 'Obstacle detection',
        estimate: {
          projectOverview: 'Basic 4WD rover',
          components: [
            {
              category: 'Microcontrollers & SBCs',
              name: 'Arduino Uno R3',
              quantity: 1,
              estimatedUnitPriceInr: 550,
              purpose: 'Main controller',
              alternatives: ['Arduino Nano'],
            },
          ],
          toolsAndMaterials: [],
          estimatedDevelopmentCostInr: 0,
          contingencyPercentage: 10,
        },
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.totalCostInr, 605); // 550 + 10%
    savedProjectId = res.body.data.id;
  });

  it('GET /api/estimate/:id retrieves the saved project', async () => {
    const res = await request(app)
      .get(`/api/estimate/${savedProjectId}`)
      .set('Authorization', `Bearer ${apiKey}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.projectName, 'Autonomous Rover');
  });

  it('PUT /api/projects/:id updates component quantity and recalculates totals', async () => {
    const res = await request(app)
      .put(`/api/projects/${savedProjectId}`)
      .set('Authorization', `Bearer ${apiKey}`)
      .send({
        estimate: {
          components: [
            {
              category: 'Microcontrollers & SBCs',
              name: 'Arduino Uno R3',
              quantity: 2,
              estimatedUnitPriceInr: 550,
              purpose: 'Main + backup controller',
              alternatives: [],
            },
          ],
          toolsAndMaterials: [],
          estimatedDevelopmentCostInr: 0,
          contingencyPercentage: 10,
        },
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.totalCostInr, 1210); // 1100 + 10%
  });

  it('DELETE /api/projects/:id removes the project', async () => {
    const del = await request(app)
      .delete(`/api/projects/${savedProjectId}`)
      .set('Authorization', `Bearer ${apiKey}`);
    assert.equal(del.status, 200);

    const getMissing = await request(app)
      .get(`/api/estimate/${savedProjectId}`)
      .set('Authorization', `Bearer ${apiKey}`);
    assert.equal(getMissing.status, 404);
  });
});

describe('Webhook Registration, Delivery, Signature & Logs', () => {
  let webhookId;
  const secret = 'test_webhook_secret_123';

  it('registers a webhook and delivers signed test + estimate.completed events', async () => {
    const reg = await request(app)
      .post('/api/webhooks/register')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({
        url: `${webhookBaseUrl}/hook`,
        events: ['estimate.completed'],
        secret,
      });

    assert.equal(reg.status, 201);
    webhookId = reg.body.data.id;

    const testRes = await request(app)
      .post('/api/webhooks/test')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({ webhookId });

    assert.equal(testRes.status, 200);
    assert.equal(testRes.body.data.status, 'delivered');
    assert.equal(receivedWebhooks.length, 1);

    const rawBody = JSON.stringify(receivedWebhooks[0].body);
    const expectedSig = `sha256=${crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex')}`;
    assert.equal(receivedWebhooks[0].headers['x-webhook-signature'], expectedSig);

    const completedRes = await request(app)
      .post('/api/webhooks/estimate-completed')
      .set('Authorization', `Bearer ${apiKey}`)
      .send({
        projectName: 'Smart Home Automation',
        estimatedCost: 8500,
        currency: 'INR',
        status: 'completed',
      });

    assert.equal(completedRes.status, 200);
    assert.equal(completedRes.body.data.dispatchedCount, 1);
    assert.equal(receivedWebhooks.length, 2);
    assert.equal(receivedWebhooks[1].body.projectName, 'Smart Home Automation');

    const logsRes = await request(app)
      .get('/api/webhooks/logs')
      .set('Authorization', `Bearer ${apiKey}`);
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.body.count >= 2);
  });
});
