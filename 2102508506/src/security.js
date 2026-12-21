// SSRF guard: this app makes outbound requests to user-supplied URLs
// (test runner + webhooks), so it must refuse internal/private targets.
const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === '::1' || l === '::') return true;
    if (l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80')) return true;
    const m = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (m) return isPrivateIp(m[1]);
    return false;
  }
  return true; // unknown format -> block
}

async function assertSafeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw Object.assign(new Error('Invalid URL'), { status: 400, code: 'invalid_url' }); }
  if (!['http:', 'https:'].includes(u.protocol)) {
    throw Object.assign(new Error('Only http/https URLs are allowed'), { status: 400, code: 'invalid_url' });
  }
  if (process.env.ALLOW_PRIVATE_TARGETS === 'true') return u;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw Object.assign(new Error('Host could not be resolved'), { status: 400, code: 'unresolvable_host' });
  if (addrs.some((a) => isPrivateIp(a.address))) {
    throw Object.assign(new Error('Target resolves to a private/internal address and is blocked'), { status: 400, code: 'blocked_target' });
  }
  return u;
}

module.exports = { assertSafeUrl, isPrivateIp };
