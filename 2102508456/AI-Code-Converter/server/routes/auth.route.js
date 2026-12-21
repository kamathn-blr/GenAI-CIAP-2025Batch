const authService = require('../services/auth.service');
const config = require('../config');
const { isAllowedOrigin } = require('../config/origins');

/**
 * GET /api/auth/session
 * Issues a short-lived HMAC-SHA256 signed HttpOnly session cookie for allowlisted browser origins.
 */
function issueSession(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const originHeader = req.headers['origin'] || req.headers['referer'];
  if (!isAllowedOrigin(originHeader, req.headers['host'])) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: Web session tokens are only issued to allowlisted browser origins.',
      code: 'FORBIDDEN_ORIGIN',
    });
  }

  const ttlMs = 15 * 60 * 1000;
  const token = authService.createSessionToken(ttlMs);
  const isProd = config.nodeEnv === 'production';

  const cookieParts = [
    `acc_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/api',
    `Max-Age=${Math.floor(ttlMs / 1000)}`,
  ];
  if (isProd) {
    cookieParts.push('Secure');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return res.status(200).json({
    success: true,
    expiresInMs: ttlMs,
  });
}

/**
 * POST /api/auth/keys
 * Generate a new external API key for a consumer (protected by requireApiKey)
 */
async function generateKey(req, res) {
  try {
    const { name } = req.body || {};
    const result = await authService.generateApiKey(name || 'API Consumer');
    return res.status(201).json({
      success: true,
      message: 'âš ï¸ Store this API key securely. It will NOT be shown again.',
      keyId: result.keyId,
      apiKey: result.apiKey,
      name: result.name,
      createdAt: result.createdAt,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to generate API key.' });
  }
}

/**
 * GET /api/auth/keys
 * List all registered API keys (without the actual key values; protected by requireApiKey)
 */
async function listKeys(req, res) {
  const keys = await authService.listKeys();
  return res.status(200).json({ success: true, count: keys.length, keys });
}

module.exports = { issueSession, generateKey, listKeys };
