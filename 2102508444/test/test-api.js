import http from 'http';
import dotenv from 'dotenv';

dotenv.config();

import healthHandler from '../api/health.js';
import generateHandler from '../api/generate.js';

const HOST = '127.0.0.1';
const PORT = 3899;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    return healthHandler(req, res);
  }
  if (pathname === '/api/generate' || pathname === '/api/web-generate') {
    return generateHandler(req, res);
  }

  res.statusCode = 404;
  res.end('Not found');
});

async function runTests() {
  await new Promise((resolve) => server.listen(PORT, HOST, resolve));
  console.log(`\n🧪 Test Server listening on http://${HOST}:${PORT}`);
  console.log('----------------------------------------------------');

  let passed = 0;
  let failed = 0;

  async function assertTest(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ FAIL: ${name} ->`, err.message);
      failed++;
    }
  }

  // 1. Health check
  await assertTest('GET /api/health returns 200 and { status: "ok" }', async () => {
    const res = await fetch(`http://${HOST}:${PORT}/api/health`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const data = await res.json();
    if (data.status !== 'ok') throw new Error(`Invalid response structure: ${JSON.stringify(data)}`);
  });

  // 2. Input validation: prompt too short (< 5 chars) for generate
  await assertTest('POST /api/generate with prompt < 5 chars returns 400', async () => {
    const res = await fetch(`http://${HOST}:${PORT}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'abc', language: 'python' }),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    const data = await res.json();
    if (!data.error) throw new Error('Expected error object');
  });

  // 3. Method check
  await assertTest('GET /api/generate returns 405 Method Not Allowed', async () => {
    const res = await fetch(`http://${HOST}:${PORT}/api/generate`);
    if (res.status !== 405) throw new Error(`Expected 405, got ${res.status}`);
  });

  // 4. Update action validation: missing existing_code returns 400
  await assertTest('POST /api/generate with action=update and missing existing_code returns 400', async () => {
    const res = await fetch(`http://${HOST}:${PORT}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', prompt: 'Add error handling', language: 'python' }),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    const data = await res.json();
    if (!data.error) throw new Error('Expected error object');
  });

  // 5. Verify action validation: missing code returns 400
  await assertTest('POST /api/generate with action=verify and missing code returns 400', async () => {
    const res = await fetch(`http://${HOST}:${PORT}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify', existing_code: '', language: 'python' }),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    const data = await res.json();
    if (!data.error) throw new Error('Expected error object');
  });

  console.log('----------------------------------------------------');
  console.log(`Results: ${passed} passed, ${failed} failed\n`);

  server.close();
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  server.close();
  process.exit(1);
});
