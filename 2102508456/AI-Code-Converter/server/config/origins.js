const config = require('./index');

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
];

/**
 * Returns the explicit list of allowed origins for CORS and Web UI session issuance.
 */
function getAllowedOrigins() {
  const list = new Set(config.cors.allowedOrigins || []);
  if (config.nodeEnv !== 'production') {
    for (const o of DEV_ORIGINS) {
      list.add(o);
    }
  }
  return list;
}

/**
 * Checks whether a given Origin (or Referer origin) is explicitly allowlisted
 * or matches the same-origin Host header.
 */
function isAllowedOrigin(originHeader, requestHost = '') {
  if (!originHeader || typeof originHeader !== 'string') {
    return false;
  }

  let normalizedOrigin;
  try {
    normalizedOrigin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  const allowed = getAllowedOrigins();
  if (allowed.has(normalizedOrigin)) {
    return true;
  }

  // Allow exact same-origin requests on Vercel / reverse-proxied deployments
  if (requestHost) {
    const cleanHost = requestHost.split(',')[0].trim();
    if (
      normalizedOrigin === `https://${cleanHost}` ||
      (config.nodeEnv !== 'production' && normalizedOrigin === `http://${cleanHost}`)
    ) {
      return true;
    }
  }

  return false;
}

module.exports = {
  getAllowedOrigins,
  isAllowedOrigin,
};
