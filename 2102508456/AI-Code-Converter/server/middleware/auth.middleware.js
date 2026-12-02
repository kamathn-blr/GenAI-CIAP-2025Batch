const authService = require('../services/auth.service');

/**
 * Extracts API key from Authorization header (Bearer <key>) or X-API-Key header
 */
function extractApiKey(req) {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  const xApiKey = req.headers['x-api-key'];
  if (xApiKey) {
    return xApiKey.trim();
  }
  return null;
}

/**
 * Parses a specific cookie value from the Cookie header
 */
function extractCookie(req, cookieName) {
  const cookieHeader = req.headers['cookie'];
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return null;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    if (name === cookieName) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Middleware: Strictly requires a valid API key. Returns 401 if missing or invalid.
 */
async function requireApiKey(req, res, next) {
  const key = extractApiKey(req);
  if (!key) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Missing API key. Provide "Authorization: Bearer <key>" or "x-api-key" header.',
      code: 'AUTH_KEY_REQUIRED',
    });
  }

  const result = await authService.validateApiKey(key);
  if (!result.valid) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Invalid or revoked API key.',
      code: 'AUTH_KEY_INVALID',
    });
  }

  req.authClient = result.client;
  next();
}

/**
 * Middleware: Supports both External API consumers (API key) and Web UI (signed HttpOnly session cookie).
 * If an API key header is provided, it validates it strictly (rejecting invalid keys with 401).
 * If no key is provided, requires a valid HMAC-SHA256 signed acc_session cookie issued by /api/auth/session.
 */
async function optionalOrClientAuth(req, res, next) {
  const key = extractApiKey(req);

  // If a key is explicitly supplied, validate it strictly
  if (key) {
    const result = await authService.validateApiKey(key);
    if (!result.valid) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: The provided API key is invalid or expired.',
        code: 'AUTH_KEY_INVALID',
      });
    }
    req.authClient = result.client;
    return next();
  }

  // Verify HMAC-signed HttpOnly browser session cookie (no spoofable header bypass)
  const sessionToken = extractCookie(req, 'acc_session');
  if (sessionToken) {
    const sessionCheck = authService.verifySessionToken(sessionToken);
    if (sessionCheck.valid) {
      req.isWebClient = true;
      return next();
    }
  }

  // Programmatic or unauthenticated request without valid API key or session cookie
  return res.status(401).json({
    success: false,
    error: 'Authentication required. Provide an API key via "Authorization: Bearer <key>".',
    code: 'AUTH_KEY_REQUIRED',
  });
}

module.exports = {
  extractApiKey,
  extractCookie,
  requireApiKey,
  optionalOrClientAuth,
};
