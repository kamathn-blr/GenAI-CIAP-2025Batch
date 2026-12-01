import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { validateCodePayload, validatePythonSource, MAX_CODE_CHARS, normalizeJavaVersion, extractTrustedClientIp } from '../../../../lib/security.js';
import { ALLOWED_INTELLIGENCE_ACTIONS, runCodeIntelligence } from '../../../../lib/intelligence.js';
import { SESSION_COOKIE_NAME, verifySessionToken, consumeSharedUserGeminiQuota } from '../../../../lib/session.js';

function readCookieFromRequest(request, cookieName) {
  const cookieHeader = request?.headers?.get?.('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === cookieName) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

export async function POST(request) {
  let sessionUser = null;
  const rawToken = readCookieFromRequest(request, SESSION_COOKIE_NAME);
  if (rawToken) {
    sessionUser = verifySessionToken(rawToken);
  }

  const callerKey = sessionUser?.sub ? `user:${sessionUser.sub}` : `ip:${extractTrustedClientIp(request?.headers)}`;
  const rl = await checkDistributedRateLimit(request, {
    clientId: callerKey,
    keyPrefix: 'intel:',
    limit: 20,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const action = body?.action;
  if (!ALLOWED_INTELLIGENCE_ACTIONS.has(action)) {
    return Response.json({ ok: false, error: 'Invalid intelligence action.' }, { status: 400 });
  }

  const pyVal = validatePythonSource(body?.python_code || '', 'python_code', MAX_CODE_CHARS);
  if (!pyVal.valid) {
    return Response.json({ ok: false, error: pyVal.error }, { status: pyVal.status });
  }
  const javaVal = validateCodePayload(body?.java_code || '// empty', 'java_code', MAX_CODE_CHARS);
  if (!javaVal.valid) {
    return Response.json({ ok: false, error: javaVal.error }, { status: javaVal.status });
  }

  const ver = normalizeJavaVersion(body?.java_version || '17');
  const quotaOk = (await consumeSharedUserGeminiQuota(callerKey, 40)).allowed;
  const result = await runCodeIntelligence({
    action,
    pythonCode: body.python_code,
    javaCode: body.java_code || '',
    javaVersion: ver.valid ? ver.value : '17',
    selectedCode: typeof body?.selected_code === 'string' ? body.selected_code : '',
    question: typeof body?.question === 'string' ? body.question : '',
    compilerError: typeof body?.compiler_error === 'string' ? body.compiler_error : '',
    verificationReport: body?.verification_report || null,
    compatibilityReport: body?.compatibility_report || null,
    apiKey: quotaOk ? process.env.GEMINI_API_KEY?.trim() || '' : '',
  });

  return Response.json(result, { status: 200, headers: rl.headers });
}
