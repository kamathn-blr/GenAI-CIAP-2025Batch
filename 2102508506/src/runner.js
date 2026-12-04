// Executes generated (or hand-written) test cases against a target base URL.
const { assertSafeUrl } = require('./security');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const MAX_TESTS = 25;
const BLOCKED_HEADERS = ['host', 'content-length', 'connection', 'transfer-encoding'];

function validateTests(tests) {
  if (!Array.isArray(tests) || !tests.length) return 'tests must be a non-empty array';
  if (tests.length > MAX_TESTS) return `At most ${MAX_TESTS} tests per run`;
  for (const [i, t] of tests.entries()) {
    if (!t || typeof t !== 'object') return `tests[${i}] must be an object`;
    if (!METHODS.includes(String(t.method).toUpperCase())) return `tests[${i}].method must be one of ${METHODS.join(', ')}`;
    if (typeof t.path !== 'string' || !t.path.startsWith('/')) return `tests[${i}].path must be a string starting with /`;
    if (!t.expect || t.expect.status == null) return `tests[${i}].expect.status is required`;
  }
  return null;
}

async function runOne(base, t, sharedHeaders) {
  const started = Date.now();
  const method = String(t.method).toUpperCase();
  const url = base.replace(/\/+$/, '') + t.path;
  const headers = { Accept: 'application/json', ...(sharedHeaders || {}), ...(t.headers || {}) };
  for (const h of Object.keys(headers)) if (BLOCKED_HEADERS.includes(h.toLowerCase())) delete headers[h];
  const hasBody = t.body != null && !['GET', 'HEAD'].includes(method);
  if (hasBody && !Object.keys(headers).some((h) => h.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';

  const res = { name: t.name || `${method} ${t.path}`, method, path: t.path, passed: false, failures: [] };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, {
      method, headers, redirect: 'manual', signal: ctrl.signal,
      body: hasBody ? (typeof t.body === 'string' ? t.body : JSON.stringify(t.body)) : undefined,
    });
    const text = (await r.text()).slice(0, 4000);
    res.status = r.status;
    res.durationMs = Date.now() - started;
    res.responseSnippet = text.slice(0, 500);

    const want = Array.isArray(t.expect.status) ? t.expect.status : [t.expect.status];
    if (!want.includes(r.status)) res.failures.push(`Expected status ${want.join(' or ')}, got ${r.status}`);
    for (const s of t.expect.bodyContains || []) {
      if (!text.includes(String(s))) res.failures.push(`Body missing expected text: "${s}"`);
    }
    if (t.expect.maxMs && res.durationMs > t.expect.maxMs) res.failures.push(`Took ${res.durationMs}ms, limit ${t.expect.maxMs}ms`);
  } catch (e) {
    res.durationMs = Date.now() - started;
    res.failures.push(e.name === 'AbortError' ? 'Request timed out after 8s' : `Request failed: ${e.message}`);
  } finally { clearTimeout(timer); }
  res.passed = res.failures.length === 0;
  return res;
}

async function runTests({ baseUrl, tests, headers }) {
  await assertSafeUrl(baseUrl);
  const results = [];
  for (const t of tests) results.push(await runOne(baseUrl, t, headers)); // sequential: polite to the target
  const passed = results.filter((r) => r.passed).length;
  return { summary: { total: results.length, passed, failed: results.length - passed }, results };
}

module.exports = { runTests, validateTests, MAX_TESTS };
