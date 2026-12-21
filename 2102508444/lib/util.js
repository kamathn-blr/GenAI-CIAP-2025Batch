const crypto = require('crypto');

const SUPPORTED_LANGUAGES = [
  { id: 'python', name: 'Python', extension: '.py', filename: 'generated.py', pkgManager: 'pip install' },
  { id: 'javascript', name: 'JavaScript', extension: '.js', filename: 'generated.js', pkgManager: 'npm install' },
  { id: 'typescript', name: 'TypeScript', extension: '.ts', filename: 'generated.ts', pkgManager: 'npm install' },
  { id: 'java', name: 'Java', extension: '.java', filename: 'Generated.java', pkgManager: 'mvn / gradle' },
  { id: 'cpp', name: 'C++', extension: '.cpp', filename: 'generated.cpp', pkgManager: 'vcpkg / conan' },
  { id: 'c', name: 'C', extension: '.c', filename: 'generated.c', pkgManager: 'make / cmake' },
  { id: 'sql', name: 'SQL', extension: '.sql', filename: 'generated.sql', pkgManager: '' },
  { id: 'go', name: 'Go', extension: '.go', filename: 'generated.go', pkgManager: 'go get' },
];

/**
 * Normalizes language string and validates support
 */
function normalizeLanguage(lang) {
  if (!lang || typeof lang !== 'string') return 'python';
  const clean = lang.trim().toLowerCase();
  
  if (clean === 'py' || clean === 'python') return 'python';
  if (clean === 'js' || clean === 'javascript') return 'javascript';
  if (clean === 'ts' || clean === 'typescript') return 'typescript';
  if (clean === 'java') return 'java';
  if (clean === 'c++' || clean === 'cpp') return 'cpp';
  if (clean === 'c') return 'c';
  if (clean === 'sql') return 'sql';
  if (clean === 'go' || clean === 'golang') return 'go';

  return null;
}

function getLanguageMeta(langId) {
  const norm = normalizeLanguage(langId) || 'python';
  return SUPPORTED_LANGUAGES.find((l) => l.id === norm) || SUPPORTED_LANGUAGES[0];
}

/**
 * Sets standard CORS headers
 */
function setCorsHeaders(req, res) {
  res.setHeader('Access-Control-Allow-Origin', req.headers['origin'] || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-api-key, X-Requested-With, Accept'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
}

/**
 * Handle OPTIONS preflight requests
 */
function handleCorsPreflight(req, res) {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

/**
 * Send JSON response cleanly
 */
function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [key, val] of Object.entries(extraHeaders)) {
    res.setHeader(key, val);
  }
  res.end(JSON.stringify(payload));
}

/**
 * Send standard Error response without leaking stack traces
 */
function sendError(res, statusCode, message, extraHeaders = {}) {
  sendJson(
    res,
    statusCode,
    {
      error: {
        status: statusCode,
        message: String(message),
      },
    },
    extraHeaders
  );
}

/**
 * Read request body safely if not parsed by Vercel
 */
async function parseBody(req, maxBytes = 1024 * 1024) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      throw new Error('Invalid JSON payload');
    }
  }

  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;

    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        reject(new Error('Request payload too large (max 1MB)'));
        req.destroy();
        return;
      }
      raw += chunk;
    });

    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Dispatch webhook safely
 * - https only (http allowed for localhost)
 * - 5 second timeout
 * - X-CG-Event: code.generated
 * - X-CG-Signature: sha256=<HMAC-SHA256>
 */
async function dispatchWebhook(webhookUrl, eventData) {
  try {
    const url = new URL(webhookUrl);
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';

    if (!isLocal && url.protocol !== 'https:') {
      return {
        delivered: false,
        error: 'Webhook URL must use HTTPS (HTTP allowed only for localhost)',
      };
    }

    const payload = JSON.stringify({
      event: 'code.generated',
      created_at: new Date().toISOString(),
      data: eventData,
    });

    const secret = process.env.WEBHOOK_SECRET || 'default-webhook-secret';
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'CodeGenerator-Webhook/1.0',
        'X-CG-Event': 'code.generated',
        'X-CG-Signature': `sha256=${signature}`,
      },
      body: payload,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    return {
      delivered: response.ok,
      status: response.status,
      error: response.ok ? null : `Target returned HTTP ${response.status}`,
    };
  } catch (err) {
    return {
      delivered: false,
      error: err.name === 'AbortError' ? 'Webhook delivery timed out after 5s' : err.message,
    };
  }
}

module.exports = {
  SUPPORTED_LANGUAGES,
  normalizeLanguage,
  getLanguageMeta,
  setCorsHeaders,
  handleCorsPreflight,
  sendJson,
  sendError,
  parseBody,
  dispatchWebhook,
};
