const crypto = require('crypto');

/**
 * Extracts and verifies an API key against the configured API_KEYS environment variable.
 * Uses crypto.timingSafeEqual to prevent timing attacks.
 * 
 * @param {import('http').IncomingMessage} req
 * @returns {{ valid: boolean, status?: number, error?: string, key?: string }}
 */
function verifyApiKey(req) {
  const configuredKeysStr = process.env.API_KEYS || '';
  const configuredKeys = configuredKeysStr
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  if (configuredKeys.length === 0) {
    // If no keys configured on server, external API access is misconfigured/disabled
    return {
      valid: false,
      status: 500,
      error: 'Server API key configuration is missing.',
    };
  }

  // Extract from x-api-key or Authorization: Bearer <token>
  let providedKey = req.headers['x-api-key'];

  if (!providedKey && req.headers['authorization']) {
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      providedKey = authHeader.slice(7).trim();
    }
  }

  if (!providedKey || typeof providedKey !== 'string') {
    return {
      valid: false,
      status: 401,
      error: 'API key is required. Provide it via "x-api-key" header or "Authorization: Bearer <key>".',
    };
  }

  const providedBuffer = Buffer.from(providedKey);

  // Compare using timingSafeEqual across all valid keys
  let matched = false;
  for (const key of configuredKeys) {
    const keyBuffer = Buffer.from(key);
    if (providedBuffer.length === keyBuffer.length) {
      if (crypto.timingSafeEqual(providedBuffer, keyBuffer)) {
        matched = true;
        break;
      }
    }
  }

  if (!matched) {
    return {
      valid: false,
      status: 403,
      error: 'Invalid API key provided.',
    };
  }

  return { valid: true, key: providedKey };
}

module.exports = {
  verifyApiKey,
};
