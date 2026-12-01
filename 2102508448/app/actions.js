'use server';

import { cookies, headers } from 'next/headers';
import { transpilePythonToJava } from '../lib/gemini.js';
import { createPublicWebhookDeliveryReport, dispatchWebhook } from '../lib/webhook.js';
import { checkDistributedRateLimit } from '../lib/rate-limit.js';
import { astCache } from '../lib/cache.js';
import {
  buildScopedTranspilationCacheKey,
  getTranspilationAccessPolicy,
} from '../lib/server-action-security.js';
import { healJavaCode } from '../lib/self-healing.js';
import { metrics } from '../lib/metrics.js';
import {
  SESSION_COOKIE_NAME,
  consumeSharedUserGeminiQuota,
  verifySessionToken,
} from '../lib/session.js';
import {
  MAX_CODE_CHARS,
  extractTrustedClientIp,
  normalizeJavaVersion,
  validatePythonSource,
} from '../lib/security.js';

const MAX_UI_GEMINI_CALLS_PER_HOUR = 100;
const UI_BUDGET_WINDOW_MS = 60 * 60 * 1000;

async function consumeSharedServerGeminiUiBudget() {
  const rl = await checkDistributedRateLimit(null, {
    clientId: 'global',
    keyPrefix: 'ui_gemini_hr:',
    limit: MAX_UI_GEMINI_CALLS_PER_HOUR,
    windowMs: UI_BUDGET_WINDOW_MS,
  });
  return rl.allowed;
}

async function getServerActionClientContext() {
  const reqHeaders = await headers();
  const clientId = extractTrustedClientIp(reqHeaders);
  const rawHost = reqHeaders.get('x-forwarded-host') || reqHeaders.get('host') || 'localhost:3000';
  const candidateHost = rawHost.split(',')[0].trim();
  const host = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(candidateHost) ? candidateHost : 'localhost:3000';
  const proto =
    reqHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https'
      ? 'https'
      : host.startsWith('localhost') || host.startsWith('127.0.0.1')
        ? 'http'
        : 'https';

  const secFetchSite = reqHeaders.get('sec-fetch-site');
  const originHeader = reqHeaders.get('origin');
  let originAllowed = secFetchSite !== 'cross-site';
  if (originAllowed && originHeader) {
    try {
      originAllowed = new URL(originHeader).host === host;
    } catch {
      originAllowed = false;
    }
  }

  return {
    clientId,
    origin: `${proto}://${host}`,
    originAllowed,
  };
}

async function requireAuthenticatedActionSession() {
  const ctx = await getServerActionClientContext();
  if (!ctx.originAllowed) {
    return {
      ...ctx,
      session: null,
      authError: { ok: false, status: 403, error: 'Cross-origin Server Action invocation rejected.' },
    };
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(rawToken);
  if (!session) {
    return {
      ...ctx,
      session: null,
      authError: {
        ok: false,
        status: 401,
        code: 'AUTH_REQUIRED',
        error: 'Sign in is required for live AI & webhook features. Please sign in or create an account.',
      },
    };
  }

  return {
    ...ctx,
    session,
    userBucketId: `user:${session.sub}`,
    authError: null,
  };
}

/**
 * Interactive Studio Server Action: executes AST cache, Gemini transpilation,
 * self-healing, and SSRF-safe webhook delivery strictly on the server without
 * exposing APP_API_KEY or GEMINI_API_KEY to the browser bundle.
 */
const MAX_GUEST_FREE_CONVERSIONS = 3;

async function consumeGuestTrialQuota(clientId) {
  const rl = await checkDistributedRateLimit(null, {
    clientId: String(clientId || 'anonymous'),
    keyPrefix: 'guest_trial:',
    limit: MAX_GUEST_FREE_CONVERSIONS,
    windowMs: 24 * 60 * 60 * 1000,
  });
  const remaining = Number(rl.headers?.['X-RateLimit-Remaining'] ?? 0);
  return { allowed: rl.allowed, remaining };
}

export async function studioTranspileAction({
  pythonCode,
  javaVersion = '17',
  webhookUrl = '',
  clientGeminiKey = '',
  bypassCache = false,
  additionalInstructions = '',
  conversionMode = 'strict',
  conversionConfig = {},
  isSelection = false,
} = {}) {
  const startTime = performance.now();
  const authCtx = await requireAuthenticatedActionSession();
  let { origin, session, userBucketId } = authCtx;
  let guestRemaining = null;
  let isGuest = false;

  if (authCtx.authError) {
    if (authCtx.authError.status === 403) {
      metrics.incTranspile(403);
      return authCtx.authError;
    }
    const trial = await consumeGuestTrialQuota(authCtx.clientId);
    if (!trial.allowed) {
      metrics.incTranspile(401);
      return {
        ok: false,
        status: 401,
        code: 'AUTH_REQUIRED',
        error: 'You have used your 3 free guest conversions. Sign in or create a free account to continue.',
      };
    }
    userBucketId = `guest:${authCtx.clientId}`;
    guestRemaining = trial.remaining;
    isGuest = true;
  }

  const rateLimit = await checkDistributedRateLimit(null, {
    clientId: userBucketId,
    keyPrefix: 'ui_transpile:',
    limit: 15,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.allowed) {
    metrics.incTranspile(429);
    metrics.incRateLimitBlock();
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: rateLimit.resetSeconds,
      error: `Rate limit exceeded${session?.email ? ` for ${session.email}` : ''} (15 requests/minute). Please retry after ${rateLimit.resetSeconds || 60}s.`,
    };
  }

  const codeValidation = validatePythonSource(pythonCode, 'python_code', MAX_CODE_CHARS);
  if (!codeValidation.valid) {
    metrics.incTranspile(codeValidation.status);
    return {
      ok: false,
      status: codeValidation.status,
      error: codeValidation.error,
    };
  }

  const versionCheck = normalizeJavaVersion(javaVersion);
  if (!versionCheck.valid) {
    metrics.incTranspile(400);
    return {
      ok: false,
      status: 400,
      error: versionCheck.error,
    };
  }
  const safeJavaVersion = versionCheck.value;
  const accessPolicy = getTranspilationAccessPolicy({
    authenticated: !isGuest,
    clientGeminiKey,
    serverGeminiKey: process.env.GEMINI_API_KEY,
  });
  const safeInstructions = typeof additionalInstructions === 'string'
    ? additionalInstructions.trim().slice(0, 300)
    : '';
  const safeMode = typeof conversionMode === 'string' ? conversionMode.trim().slice(0, 24) : 'strict';
  const cfgTag = JSON.stringify({
    m: safeMode,
    p: conversionConfig?.packageName || 'com.jforge.ciap',
    c: conversionConfig?.className || 'Solution',
    ic: conversionConfig?.includeComments !== false,
    jd: Boolean(conversionConfig?.includeJavadoc),
    im: conversionConfig?.includeMain !== false,
    sel: Boolean(isSelection),
  });
  const effectivePython = safeInstructions
    ? `# Additional Instructions: ${safeInstructions}\n${pythonCode}`
    : pythonCode;
  // Ignore cache bypass for anonymous callers using server GEMINI_API_KEY
  const effectiveBypassCache = Boolean(bypassCache && accessPolicy.clientGeminiKey);
  const cacheKey = buildScopedTranspilationCacheKey({
    scope: userBucketId,
    configTag: cfgTag,
    pythonCode: effectivePython,
    javaVersion: safeJavaVersion,
  });
  const cachedHit = !effectiveBypassCache ? astCache.get(cacheKey) : null;

  try {
    let javaCode = '';
    let engine = '';
    let summary = '';
    let isCacheHit = false;
    let selfHealing = null;

    if (cachedHit) {
      javaCode = cachedHit.javaCode;
      engine = cachedHit.engine;
      summary = `${cachedHit.summary} (Served from Semantic AST Cache)`;
      selfHealing = cachedHit.selfHealing;
      isCacheHit = true;
      metrics.incCacheHit();
    } else {
      metrics.incCacheMiss();
      const userQuotaOk = accessPolicy.clientGeminiKey
        ? true
        : !isGuest && (await consumeSharedUserGeminiQuota(session?.sub || userBucketId)).allowed;
      const skipServerKey =
        accessPolicy.forceDeterministic ||
        (!accessPolicy.clientGeminiKey && (!userQuotaOk || !(await consumeSharedServerGeminiUiBudget())));

      const transpiled = await transpilePythonToJava(
        effectivePython,
        `Java ${safeJavaVersion} LTS`,
        accessPolicy.clientGeminiKey,
        {
          skipServerKey,
          conversionMode: safeMode,
          conversionConfig,
          isSelection: Boolean(isSelection),
        }
      );

      const healed = await healJavaCode({
        javaCode: transpiled.javaCode,
        pythonCode,
        apiKey: accessPolicy.clientGeminiKey || (skipServerKey ? '' : accessPolicy.serverGeminiKey),
        targetVersion: `Java ${safeJavaVersion} LTS`,
      });

      javaCode = healed.javaCode;
      engine = transpiled.engine;
      summary = transpiled.summary;
      selfHealing = healed.self_healing;

      if (selfHealing?.repaired) {
        metrics.incSelfHealingCorrection(selfHealing.corrections_applied?.length || 1);
      }

      if (selfHealing?.syntax_valid !== false) {
        astCache.set(cacheKey, {
          javaCode,
          engine,
          summary,
          selfHealing,
          javaVersion: safeJavaVersion,
        });
      }
    }

    const executionTimeMs = Math.max(1, Math.round(performance.now() - startTime));
    metrics.observeDuration(executionTimeMs / 1000);

    let webhookDelivery = null;
    const rawWebhookUrl = typeof webhookUrl === 'string' ? webhookUrl.trim() : '';
    if (rawWebhookUrl) {
      const resolvedWebhookUrl =
        rawWebhookUrl === '/api/v1/webhook-demo' ? `${origin}/api/v1/webhook-demo` : rawWebhookUrl;

      const report = await dispatchWebhook({
        webhookUrl: resolvedWebhookUrl,
        allowLocalDemo: rawWebhookUrl === '/api/v1/webhook-demo',
        payload: {
          data: {
            source_language: 'python',
            target_language: 'java',
            java_version: safeJavaVersion,
            execution_time_ms: executionTimeMs,
            python_lines: (pythonCode.match(/\n/g) || []).length + 1,
            java_preview: javaCode.split('\n').slice(0, 6).join('\n') + '\n// ...',
            cache_hit: isCacheHit,
          },
        },
      });
      if (report) {
        metrics.incWebhookDispatch(report.ok);
        webhookDelivery = createPublicWebhookDeliveryReport(report);
      }
    }

    metrics.incTranspile(200);
    return {
      ok: true,
      status: 200,
      engine,
      summary,
      guestRemaining,
      cache: {
        hit: isCacheHit,
        key: cacheKey,
        hits: isCacheHit ? cachedHit.hits : 0,
        latency_ms: executionTimeMs,
      },
      self_healing: selfHealing,
      data: {
        source_language: 'python',
        target_language: 'java',
        java_version: safeJavaVersion,
        execution_time_ms: executionTimeMs,
        java_code: javaCode,
      },
      webhook_delivery: webhookDelivery,
    };
  } catch {
    metrics.incTranspile(500);
    return {
      ok: false,
      status: 500,
      error: 'Internal server error during studio transpilation.',
    };
  }
}

/**
 * Webhook Inspector Server Action: dispatches an SSRF-checked & HMAC-signed webhook.
 * Signature material is returned only for an explicitly supplied test secret.
 */
export async function studioDispatchWebhookAction({
  webhookUrl = '/api/v1/webhook-demo',
  eventType = 'code.conversion.completed',
  pythonCode = '',
  javaCode = '',
  latencyMs = 31,
  customSecret = '',
} = {}) {
  const { origin, userBucketId, authError } = await requireAuthenticatedActionSession();
  if (authError) {
    return authError;
  }
  const rateLimit = await checkDistributedRateLimit(null, {
    clientId: userBucketId,
    keyPrefix: 'ui_webhook:',
    limit: 15,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return { ok: false, status: 429, retryAfterSeconds: rateLimit.resetSeconds, error: 'Webhook test rate limit exceeded.' };
  }

  const rawTarget = (typeof webhookUrl === 'string' && webhookUrl.trim()) || '/api/v1/webhook-demo';
  const resolvedTarget = rawTarget === '/api/v1/webhook-demo' ? `${origin}/api/v1/webhook-demo` : rawTarget;
  const safeCustomSecret =
    typeof customSecret === 'string' && customSecret.trim() ? customSecret.trim() : undefined;

  const report = await dispatchWebhook({
    webhookUrl: resolvedTarget,
    allowLocalDemo: rawTarget === '/api/v1/webhook-demo',
    signingSecret: safeCustomSecret,
    eventType: String(eventType || 'code.conversion.completed').slice(0, 80),
    payload: {
      data: {
        source_language: 'python',
        target_language: 'java',
        execution_time_ms: Number(latencyMs) || 31,
        python_lines: ((pythonCode || '').match(/\n/g) || []).length + 1,
        java_preview: (javaCode || '').split('\n').slice(0, 6).join('\n') + '\n// ...',
      },
    },
  });

  if (report) {
    metrics.incWebhookDispatch(report.ok);
  }

  return {
    ok: Boolean(report?.dispatched),
    status: report?.statusCode ?? 502,
    error: report?.error || null,
    entry: {
      id: report?.deliveryId || 'wh_local_err',
      statusCode: report?.statusCode ?? 502,
      eventType: report?.headers?.['X-Event-Type'] || eventType,
      timestamp: report?.timestamp || new Date().toISOString(),
      targetUrl: rawTarget,
      headers: createPublicWebhookDeliveryReport(report, { includeSignature: Boolean(safeCustomSecret) })?.headers || {
        'Content-Type': 'application/json',
        'X-Event-Type': eventType,
      },
      payload: report?.payload || { error: report?.error || 'Dispatch blocked or failed' },
    },
  };
}

