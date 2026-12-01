import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { validateCodePayload, validatePythonSource, MAX_CODE_CHARS, normalizeJavaVersion } from '../../../../lib/security.js';
import { verifyConversionBehavior } from '../../../../lib/verification.js';

export const maxDuration = 30;

export async function POST(request) {
  const rl = await checkDistributedRateLimit(request, {
    keyPrefix: 'verify:',
    limit: 12,
    windowMs: 60 * 1000,
  });

  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const pyValidation = validatePythonSource(body?.python_code, 'python_code', MAX_CODE_CHARS);
  if (!pyValidation.valid) {
    return Response.json({ ok: false, error: pyValidation.error }, { status: pyValidation.status });
  }

  const javaValidation = validateCodePayload(body?.java_code, 'java_code', MAX_CODE_CHARS);
  if (!javaValidation.valid) {
    return Response.json({ ok: false, error: javaValidation.error }, { status: javaValidation.status });
  }

  const requestedTarget = normalizeJavaVersion(body?.java_version || '21').value || '21';
  const stdin = typeof body?.stdin === 'string' ? body.stdin.slice(0, 4096) : '';
  const testCases = Array.isArray(body?.test_cases) ? body.test_cases.slice(0, 4) : null;
  const result = await verifyConversionBehavior({
    pythonCode: body.python_code,
    javaCode: body.java_code,
    stdin,
    testCases,
  });

  return Response.json(
    {
      ...result,
      requestedJavaVersion: `Java ${requestedTarget} LTS`,
      actualSandboxRuntime: {
        python: 'CPython 3.13 (Wandbox)',
        java: 'OpenJDK 21 (Wandbox)',
      },
    },
    { status: 200, headers: rl.headers }
  );
}
