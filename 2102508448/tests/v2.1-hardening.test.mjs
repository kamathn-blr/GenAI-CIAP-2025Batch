import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkDistributedRateLimit, readBoundedJson } from '../lib/rate-limit.js';
import { POST as verifyPost } from '../app/api/v1/verify/route.js';
import { POST as migratePost } from '../app/api/v1/projects/migrate/route.js';
import { runCodeIntelligence } from '../lib/intelligence.js';
import {
  validateMavenCoordinate,
  clearMavenRegistryCache,
  DEPENDENCY_STATUS,
  DEPENDENCY_STATUS_LABELS,
} from '../lib/maven-registry.js';
import { detectPythonDependencies, enrichDependenciesWithRegistry } from '../lib/compatibility.js';
import { runPythonInSandbox } from '../lib/python-sandbox.js';
import { runJavaInSandbox } from '../lib/java-sandbox.js';
import { verifyConversionBehavior } from '../lib/verification.js';

test('V2.1 Rate Limiting & Body Size: returns 429 with Retry-After and 413 on oversized JSON', async () => {
  const reqHeaders = new Headers({ 'x-real-ip': '203.0.113.210' });
  const reqStub = { headers: reqHeaders };
  await checkDistributedRateLimit(reqStub, { keyPrefix: 'v21_rl_test:', limit: 2, windowMs: 15000 });
  await checkDistributedRateLimit(reqStub, { keyPrefix: 'v21_rl_test:', limit: 2, windowMs: 15000 });
  const blocked = await checkDistributedRateLimit(reqStub, { keyPrefix: 'v21_rl_test:', limit: 2, windowMs: 15000 });

  assert.equal(blocked.allowed, false);
  assert.equal(blocked.response.status, 429);
  assert.ok(Number(blocked.response.headers.get('Retry-After')) >= 1);
  assert.equal(blocked.response.headers.get('X-RateLimit-Remaining'), '0');

  // Verify route returns Retry-After cleanly when throttled
  const ipVerify = '203.0.113.211';
  let lastRes = null;
  for (let i = 0; i < 13; i++) {
    lastRes = await verifyPost(
      new Request('http://localhost/api/v1/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-real-ip': ipVerify },
        body: JSON.stringify({ python_code: '', java_code: '' }),
      })
    );
  }
  assert.equal(lastRes.status, 429);
  assert.ok(Number(lastRes.headers.get('Retry-After')) >= 1);

  // Oversized body check (413)
  const bigReq = new Request('http://localhost/api/v1/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: 'x'.repeat(2000) }),
  });
  const bounded = await readBoundedJson(bigReq, 512);
  assert.equal(bounded.ok, false);
  assert.equal(bounded.status, 413);
});

test('V2.1 Selection Conversion: handles expressions, functions, external variables, and unsupported eval warnings', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const exprRes = await runCodeIntelligence({
      action: 'convert-selection',
      pythonCode: 'x = 5\ny = 3\nval = x * y + 10\nprint(val)',
      selectedCode: 'x * y + 10',
      javaCode: '',
      javaVersion: '21',
    });
    assert.equal(exprRes.ok, true);
    assert.ok(exprRes.selectionContext.externalVariables.includes('x'));
    assert.ok(exprRes.selectionContext.externalVariables.includes('y'));

    const evalRes = await runCodeIntelligence({
      action: 'convert-selection',
      pythonCode: 'eval("1 + 1")',
      selectedCode: 'eval("1 + 1")',
      javaCode: '',
      javaVersion: '21',
    });
    assert.equal(evalRes.selectionContext.hasUnsupported, true);
    assert.ok(evalRes.javaCode.includes('WARNING:'));
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }

  const pageSrc = fs.readFileSync('app/page.jsx', 'utf8');
  assert.ok(pageSrc.includes('mergeSelectionIntoJavaClass'));
  assert.ok(pageSrc.includes('handleRedoJava'));
});

test('V2.1 Maven Migration: handles nested packages, circular imports, multiple entrypoints, and validation tiers', async () => {
  const res = await migratePost(
    new Request('http://localhost/api/v1/projects/migrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.215' },
      body: JSON.stringify({
        java_version: '21',
        skip_registry: true,
        files: [
          { path: 'pkg_a/alpha.py', content: 'from pkg_b import beta\nimport unknown_pkg\ndef run_a():\n    return beta.run_b()' },
          { path: 'pkg_b/beta.py', content: 'from pkg_a import alpha\ndef run_b():\n    return 1' },
          { path: 'main.py', content: 'if __name__ == "__main__":\n    print("m1")' },
          { path: 'cli.py', content: 'if __name__ == "__main__":\n    print("m2")' },
        ],
      }),
    })
  );

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.validationStatus.exported, true);
  assert.equal(data.validationStatus.compilationVerified, false);
  assert.equal(data.validationStatus.testVerified, false);
  assert.equal(data.plan.entrypoints.length, 2);
  assert.ok(data.plan.circularDependencies.length >= 1);
  assert.ok(data.plan.missingDependencies.some((d) => d.module === 'unknown_pkg'));
});

test('V2.1 Dependency Registry Validation: rejects injection, verifies metadata via Maven Central, degrades safely offline', async () => {
  clearMavenRegistryCache();
  assert.equal(Object.keys(DEPENDENCY_STATUS).length, 6);
  assert.equal(DEPENDENCY_STATUS_LABELS[DEPENDENCY_STATUS.REGISTRY_VALIDATED], 'Registry validated');

  const badCoord = await validateMavenCoordinate({ groupId: 'https://evil.com', artifactId: '../x' });
  assert.equal(badCoord.validSyntax, false);
  assert.equal(badCoord.registryValidated, false);

  const mockHitFetch = async (url) => {
    assert.ok(url.startsWith('https://search.maven.org/solrsearch/select?'));
    return {
      ok: true,
      json: async () => ({ response: { docs: [{ g: 'org.slf4j', a: 'slf4j-api', latestVersion: '2.0.16' }] } }),
    };
  };
  const deps = detectPythonDependencies('import logging\nimport fake_custom_mod\n');
  const enriched = await enrichDependenciesWithRegistry(deps, { fetchImpl: mockHitFetch });
  const logDep = enriched.find((d) => d.pythonPkg === 'logging');
  const unknownDep = enriched.find((d) => d.pythonPkg === 'fake_custom_mod');
  assert.equal(logDep.registryValidated, true);
  assert.equal(logDep.latestMavenVersion, '2.0.16');
  assert.equal(logDep.compileVerified, false);
  assert.equal(unknownDep.statusKey, DEPENDENCY_STATUS.UNSUPPORTED);

  clearMavenRegistryCache();
  const offlineEnriched = await enrichDependenciesWithRegistry(deps, {
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  const logOffline = offlineEnriched.find((d) => d.pythonPkg === 'logging');
  assert.equal(logOffline.registryValidated, false);
});

test('V2.1 Verification Accuracy: handles missing status fields and multi-case runtime errors truthfully', async () => {
  const pyMissing = await runPythonInSandbox('print(1)', {
    fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
  });
  assert.equal(pyMissing.sandboxUnavailable, true);
  assert.equal(pyMissing.ok, false);

  const javaMissing = await runJavaInSandbox('class S { public static void main(String[] a){} }', {
    fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
  });
  assert.equal(javaMissing.sandboxUnavailable, true);
  assert.equal(javaMissing.ok, false);

  // Case 2 fails Java execution at runtime -> must NOT report javaPassed: true
  let call = 0;
  const caseFailReport = await verifyConversionBehavior({
    pythonCode: 'x = int(input())\nprint(x)',
    javaCode: 'public class Solution { public static void main(String[] a){} }',
    testCases: [
      { name: 'Case 1', stdin: '5' },
      { name: 'Case 2', stdin: 'bad' },
    ],
    fetchImpl: async (_u, opts) => {
      call++;
      const b = JSON.parse(opts.body);
      if (b.stdin === 'bad' && !b.compiler.includes('cpython')) {
        return { ok: true, json: async () => ({ status: '1', program_error: 'NumberFormatException', program_output: '' }) };
      }
      return { ok: true, json: async () => ({ status: '0', program_output: `${b.stdin}\n` }) };
    },
  });
  assert.ok(call >= 4);
  assert.equal(caseFailReport.javaPassed, false);
  assert.equal(caseFailReport.status, 'execution_failed');
  assert.equal(caseFailReport.outputMatch, false);
});

test('V2.1 Security & Auth Source Hardening: prevents login account enumeration and enforces OTP limits', () => {
  const dbSrc = fs.readFileSync('lib/db.js', 'utf8');
  assert.equal(dbSrc.includes('No account found with this email'), false);
  assert.equal(dbSrc.includes('Incorrect password. Please try again.'), false);
  assert.ok(dbSrc.includes('Invalid email or password.'));
  assert.ok(dbSrc.includes('attempts >= 5'));
  assert.ok(dbSrc.includes('consumeSharedRateLimit'));
});
