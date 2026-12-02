const windows = new Map();

function sameOrigin(req) {
  try {
    const host = new URL(`http://${req.headers.host || ''}`).hostname;
    const source = req.headers.origin || req.headers.referer;
    if (process.env.ALLOW_LOCAL_UI === 'true' && ['localhost', '127.0.0.1'].includes(host)) return true;
    return Boolean(source) && new URL(source).hostname === host;
  } catch (_) { return false; }
}
function clientIp(req) { return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown'; }
function limitIp(req, res) {
  const limit = Number(process.env.UI_RATE_LIMIT_PER_MIN) > 0 ? Number(process.env.UI_RATE_LIMIT_PER_MIN) : 5;
  const now = Date.now(), ip = clientIp(req); let window = windows.get(ip);
  if (!window || now - window.windowStart >= 60000) window = { windowStart: now, count: 0 };
  // In-memory counters are per serverless instance; use Vercel KV/Upstash for strict production limits.
  if (windows.size > 100) windows.forEach((value, key) => { if (now - value.windowStart > 120000) windows.delete(key); });
  const reset = Math.floor((window.windowStart + 60000) / 1000), remaining = Math.max(0, limit - window.count);
  res.setHeader('X-RateLimit-Limit', String(limit)); res.setHeader('X-RateLimit-Remaining', String(remaining)); res.setHeader('X-RateLimit-Reset', String(reset));
  if (window.count >= limit) { const retry = Math.max(1, Math.ceil((window.windowStart + 60000 - now) / 1000)); res.setHeader('Retry-After', String(retry)); res.status(429).json({ error: 'Rate limit exceeded', retry_after_seconds: retry }); return false; }
  window.count += 1; windows.set(ip, window); res.setHeader('X-RateLimit-Remaining', String(limit - window.count)); return true;
}
module.exports = { sameOrigin, limitIp };
