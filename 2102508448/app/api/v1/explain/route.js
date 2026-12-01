import { NextResponse } from 'next/server.js';
import { validateApiKey } from '../../../../lib/auth.js';
import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { metrics } from '../../../../lib/metrics.js';
import { explainPythonToJava } from '../../../../lib/explain.js';
import { MAX_CODE_CHARS, normalizeJavaVersion, validatePythonSource } from '../../../../lib/security.js';

/**
 * POST /api/v1/explain
 * Compiler Diagnostics & AST Transformation Analysis Endpoint
 */
export async function POST(request) {
  metrics.incExplainRequest();
  // 1. Authenticate via x-api-key header (Timing-safe)
  const auth = validateApiKey(request);
  if (!auth.isValid) {
    return auth.response;
  }

  // 2. Abuse Prevention: Distributed Rate Limiting Guard
  const rateLimit = await checkDistributedRateLimit(request, { limit: 60, keyPrefix: 'api_explain:' });
  if (!rateLimit.allowed) {
    return rateLimit.response;
  }

  // 3. Parse bounded request body
  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const { python_code, java_version = '17' } = body || {};
  const codeCheck = validatePythonSource(python_code, 'python_code', MAX_CODE_CHARS);
  if (!codeCheck.valid) {
    return NextResponse.json(
      {
        status: 'error',
        http_code: codeCheck.status,
        error: codeCheck.status === 413 ? 'Payload Too Large' : 'Bad Request',
        message: codeCheck.error,
      },
      { status: codeCheck.status }
    );
  }

  const versionCheck = normalizeJavaVersion(java_version);
  if (!versionCheck.valid) {
    return NextResponse.json(
      {
        status: 'error',
        http_code: 400,
        error: 'Bad Request',
        message: versionCheck.error,
      },
      { status: 400 }
    );
  }
  const data = await explainPythonToJava(python_code, versionCheck.value);
  return NextResponse.json(
    {
      status: 'success',
      http_code: 200,
      data,
    },
    { status: 200 }
  );
}
