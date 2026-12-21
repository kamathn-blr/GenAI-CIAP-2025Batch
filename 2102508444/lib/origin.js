/**
 * Same-origin check for browser-facing endpoints.
 * Validates that Origin or Referer header matches the Request Host header or ALLOWED_ORIGINS.
 */

function verifySameOrigin(req) {
  const origin = req.headers['origin'];
  const referer = req.headers['referer'];
  const host = req.headers['host'];

  // Allowed origins from environment (comma-separated)
  const allowedOriginsEnv = process.env.ALLOWED_ORIGINS || '';
  const allowedOrigins = allowedOriginsEnv
    .split(',')
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);

  // Extract host or origin URL
  let incomingHost = null;

  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      incomingHost = parsedOrigin.host.toLowerCase();
      // Direct origin match check against allowed origins
      if (allowedOrigins.includes(origin.toLowerCase()) || allowedOrigins.includes(parsedOrigin.origin.toLowerCase())) {
        return { valid: true };
      }
    } catch {
      // Invalid URL in origin header
      return { valid: false, error: 'Malformed Origin header' };
    }
  } else if (referer) {
    try {
      const parsedReferer = new URL(referer);
      incomingHost = parsedReferer.host.toLowerCase();
      // Check origin
      if (allowedOrigins.includes(parsedReferer.origin.toLowerCase())) {
        return { valid: true };
      }
    } catch {
      return { valid: false, error: 'Malformed Referer header' };
    }
  } else {
    // If neither origin nor referer is provided on a web-generate call, reject
    return { valid: false, error: 'Missing Origin or Referer header for browser request' };
  }

  // Compare incomingHost with request Host
  if (host) {
    const cleanHost = host.toLowerCase();
    if (incomingHost === cleanHost) {
      return { valid: true };
    }
    // Also allow port differences in localhost / dev
    if ((cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1')) &&
        (incomingHost.startsWith('localhost') || incomingHost.startsWith('127.0.0.1'))) {
      return { valid: true };
    }
  }

  // Check if incomingHost is explicitly allowed
  if (allowedOrigins.some((ao) => {
    try {
      return new URL(ao).host.toLowerCase() === incomingHost;
    } catch {
      return ao.toLowerCase() === incomingHost;
    }
  })) {
    return { valid: true };
  }

  return {
    valid: false,
    error: `Forbidden: Request origin '${origin || referer}' does not match host '${host}'.`,
  };
}

module.exports = {
  verifySameOrigin,
};
