import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { validatePythonSource, MAX_CODE_CHARS } from '../../../../lib/security.js';
import { runPythonInSandbox } from '../../../../lib/python-sandbox.js';

export const maxDuration = 30;

export async function POST(request) {
  const rl = await checkDistributedRateLimit(request, {
    keyPrefix: 'run_py:',
    limit: 15,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const pyVal = validatePythonSource(body?.python_code, 'python_code', MAX_CODE_CHARS);
  if (!pyVal.valid) {
    return Response.json({ ok: false, error: pyVal.error }, { status: pyVal.status });
  }

  const stdin = typeof body?.stdin === 'string' ? body.stdin.slice(0, 4096) : '';
  const result = await runPythonInSandbox(body.python_code, { stdin });
  return Response.json(result, { status: 200, headers: rl.headers });
}
