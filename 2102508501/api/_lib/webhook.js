const crypto = require('crypto');
const dns = require('dns/promises');
const net = require('net');

function isInternalIp(ip) {
  if (net.isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  const value = ip.toLowerCase();
  return value === '::1' || value.startsWith('fc') || value.startsWith('fd') || /^fe[89ab]/.test(value);
}

async function validateWebhookUrl(url) {
  try {
    if (typeof url !== 'string' || url.length > 2048) return { valid: false, reason: 'must be 2048 characters or fewer' };
    const parsed = new URL(url);
    const local = process.env.ALLOW_PRIVATE_WEBHOOKS === 'true';
    if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) return { valid: false, reason: 'must use HTTPS' };
    if (parsed.username || parsed.password) return { valid: false, reason: 'must not include username or password' };
    if (!local) {
      if (parsed.hostname.toLowerCase() === 'localhost') return { valid: false, reason: 'localhost is not allowed' };
      const addresses = await dns.lookup(parsed.hostname, { all: true });
      if (!addresses.length || addresses.some(({ address }) => isInternalIp(address))) return { valid: false, reason: 'internal addresses are not allowed' };
    }
    return { valid: true };
  } catch (_) { return { valid: false, reason: 'must be a valid URL' }; }
}

function signPayload(timestamp, rawBody, secret = process.env.WEBHOOK_SECRET) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

function verifySignature(header, rawBody, secret = process.env.WEBHOOK_SECRET) {
  const parts = Object.fromEntries(String(header || '').split(',').map((item) => item.split('=')));
  const timestamp = Number(parts.t);
  if (!secret || !Number.isFinite(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300 || !parts.v1) return false;
  const expected = Buffer.from(signPayload(timestamp, rawBody, secret), 'hex');
  const received = Buffer.from(parts.v1, 'hex');
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

async function deliverWebhook(url, event, data) {
  const deliveryId = crypto.randomUUID();
  try {
    const valid = await validateWebhookUrl(url);
    if (!valid.valid) return { attempted: false, delivered: false, status: null, error: valid.reason, deliveryId };
    if (!process.env.WEBHOOK_SECRET) return { attempted: false, delivered: false, status: null, error: 'WEBHOOK_SECRET not configured', deliveryId };
    const rawBody = JSON.stringify({ id: deliveryId, event, created_at: new Date().toISOString(), data });
    const timestamp = Math.floor(Date.now() / 1000);
    const headers = { 'Content-Type': 'application/json', 'User-Agent': 'PhishGuard-Webhook/1.0', 'X-PhishGuard-Event': event, 'X-PhishGuard-Delivery': deliveryId, 'X-PhishGuard-Signature': `t=${timestamp},v1=${signPayload(timestamp, rawBody)}` };
    let status = null; let error;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(url, { method: 'POST', headers, body: rawBody, signal: AbortSignal.timeout(5000), redirect: 'manual' });
        status = response.status;
        if (response.ok) return { attempted: true, delivered: true, status, deliveryId };
        error = `Webhook returned ${status}`;
        if (status < 500) break;
      } catch (err) { error = err.message; }
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return { attempted: true, delivered: false, status, error, deliveryId };
  } catch (err) { return { attempted: false, delivered: false, status: null, error: err.message, deliveryId }; }
}

module.exports = { deliverWebhook, validateWebhookUrl, signPayload, verifySignature, isInternalIp };
