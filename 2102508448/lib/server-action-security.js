import { astCache } from './cache.js';

function sanitizeClientGeminiKey(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120 || !/^[\x21-\x7E]+$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Keep anonymous trials deterministic. An unauthenticated caller must never
 * consume a server-managed model credential, even when invoking an action
 * directly rather than through the Studio UI.
 */
export function getTranspilationAccessPolicy({
  authenticated = false,
  clientGeminiKey = '',
  serverGeminiKey = '',
} = {}) {
  const permittedClientKey = authenticated ? sanitizeClientGeminiKey(clientGeminiKey) || '' : '';
  return {
    clientGeminiKey: permittedClientKey,
    serverGeminiKey: authenticated && !permittedClientKey ? String(serverGeminiKey || '').trim() : '',
    forceDeterministic: !authenticated,
  };
}

export function buildScopedTranspilationCacheKey({ scope, configTag, pythonCode, javaVersion }) {
  const safeScope = String(scope || 'anonymous').slice(0, 160);
  return astCache.computeKey(`${safeScope}\n${configTag}\n${pythonCode}`, javaVersion);
}
