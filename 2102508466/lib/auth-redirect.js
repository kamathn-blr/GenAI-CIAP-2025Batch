function sameOrigin(req) {
  const originValue = Array.isArray(req.headers.origin) ? req.headers.origin[0] : req.headers.origin;
  const hostValue = req.headers['x-forwarded-host'] || req.headers.host;
  if (typeof originValue !== 'string' || typeof hostValue !== 'string') return null;
  try {
    const origin = new URL(originValue);
    const host = String(hostValue).split(',')[0].trim().toLowerCase();
    const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase().replace(/:$/, '');
    const protocol = protoHeader ? `${protoHeader}:` : (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http:' : 'https:');
    return origin.host.toLowerCase() === host && origin.protocol === protocol ? origin.origin : null;
  } catch { return null; }
}

function authRedirect(req) {
  const configured = process.env.APP_URL;
  if (!configured) return sameOrigin(req);
  try {
    const url = new URL(configured);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error();
    return url.origin;
  } catch {
    throw Object.assign(new Error('APP_URL must be an application origin such as http://localhost:3000.'), { status: 503 });
  }
}

module.exports = authRedirect;
