import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { validateCodePayload, MAX_CODE_CHARS } from '../../../../lib/security.js';
import { runJavaInSandbox } from '../../../../lib/java-sandbox.js';

export const maxDuration = 30;

export async function POST(request) {
  const rl = await checkDistributedRateLimit(request, {
    keyPrefix: 'run_java:',
    limit: 15,
    windowMs: 60 * 1000,
  });

  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const javaCode = body?.java_code;
  const stdin = typeof body?.stdin === 'string' ? body.stdin.slice(0, 4096) : '';
  const validation = validateCodePayload(javaCode, 'java_code', MAX_CODE_CHARS);
  if (!validation.valid) {
    return Response.json({ ok: false, error: validation.error }, { status: validation.status });
  }

  const result = await runJavaInSandbox(javaCode, { stdin });
  return Response.json(result, { status: 200, headers: rl.headers });
}
