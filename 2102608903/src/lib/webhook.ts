import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

export function webhookSignature(secret: string, timestamp: string, id: string, body: string) {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${id}.${body}`).digest('hex')}`;
}

// Receivers must also persist event IDs to prevent processing a valid delivery twice.
export function verifyWebhook(secret: string, timestamp: string, id: string, body: string, signature: string, now = Date.now()) {
  if (secret.length < 32 || !/^\d{10}$/.test(timestamp) || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) ||
      !/^sha256=[a-f0-9]{64}$/.test(signature) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(webhookSignature(secret, timestamp, id, body)));
}

export function webhookDestination(value: string) {
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
  // Public HTTPS destinations on standard port 443 only; reject IP literals and internal suffixes.
  if (
    url.protocol !== 'https:' ||
    (url.port && url.port !== '443') ||
    url.username ||
    url.password ||
    url.hash ||
    isIP(host) ||
    !host.includes('.') ||
    ['.localhost', '.local', '.internal', '.arpa', '.home', '.lan'].some(s => host.endsWith(s))
  ) {
    throw new Error('Webhook destination must be a public HTTPS hostname on port 443 without credentials or fragments.');
  }
  return url;
}

function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^::ffff:/, '');
  if (
    ip === '::1' ||
    ip === '::' ||
    /^(?:fc|fd|fe[89ab]|ff|64:ff9b:)/.test(ip)
  ) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  const [a, b, c] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function postPinnedHttps(
  destination: URL,
  pinned: { address: string; family: number },
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      {
        hostname: destination.hostname,
        port: 443,
        path: `${destination.pathname}${destination.search}`,
        method: 'POST',
        servername: destination.hostname,
        headers: { ...headers, 'content-length': String(Buffer.byteLength(body)) },
        signal: AbortSignal.timeout(timeoutMs),
        lookup: (_host, opts, cb) => {
          if (opts && typeof opts === 'object' && 'all' in opts && opts.all) {
            cb(null, [{ address: pinned.address, family: pinned.family }]);
          } else {
            cb(null, pinned.address, pinned.family);
          }
        },
      },
      res => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

export async function sendCatalogWebhook({ url, secret, courses, eventId = randomUUID(), fetchImpl = fetch, timeoutMs = 10_000 }: {
  url: string; secret: string; courses: unknown[]; eventId?: string;
  fetchImpl?: typeof fetch; timeoutMs?: number;
}) {
  const destination = webhookDestination(url);
  if (secret.length < 32) throw new Error('Webhook secret must contain at least 32 characters.');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(eventId)) throw new Error('Invalid webhook event ID.');
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({ id: eventId, type: 'catalog.updated', data: { courses } });
  const headers = {
    'content-type': 'application/json',
    'x-curio-id': eventId,
    'x-curio-timestamp': timestamp,
    'x-curio-signature': webhookSignature(secret, timestamp, eventId, body),
  };

  let status: number;
  if (fetchImpl === fetch) {
    const records = await lookup(destination.hostname, { all: true });
    if (!records.length || records.some(r => isPrivateIp(r.address))) {
      throw new Error('Webhook destination must resolve to a public IP address.');
    }
    const pinned = records.find(r => r.family === 4) ?? records[0];
    status = await postPinnedHttps(destination, pinned, headers, body, timeoutMs);
  } else {
    const response = await fetchImpl(destination, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      headers,
      body,
    });
    await response.body?.cancel();
    status = response.status;
  }

  if (status < 200 || status >= 300) {
    throw new Error(`Webhook delivery failed with HTTP ${status}.`);
  }
  return { eventId, status };
}
