// Sends signed webhooks and checks signatures.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { ApiError } from './http.js';

// Private/internal addresses that webhooks must never reach.
const blocked = new BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) {
  blocked.addSubnet(ip, bits, 'ipv4');
}
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');

const isPublic = (address) =>
  isIP(address) === 4 ? !blocked.check(address, 'ipv4') : publicV6.check(address, 'ipv6');

export async function checkWebhookUrl(value) {
  const bad = (message) => new ApiError(400, 'invalid_webhook_url', message);
  let url;
  try {
    url = new URL(value);
  } catch {
    throw bad('"webhook_url" is not a valid URL.');
  }
  if (url.protocol !== 'https:') throw bad('"webhook_url" must start with https://');
  let addresses;
  try {
    addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true });
  } catch {
    throw bad('The webhook host could not be found.');
  }
  if (!addresses.every((a) => isPublic(a.address))) throw bad('The webhook address must be public.');
  return url.href;
}

export function sign(timestamp, body, secret) {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function verifySignature(timestamp, body, signature, secret) {
  if (!timestamp || !signature) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 || Number.isNaN(Number(timestamp))) return false;
  const expected = Buffer.from(sign(timestamp, body, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function sendWebhook(url, event, data) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return { delivered: false, error: 'WEBHOOK_SECRET is not set on the server.' };

  const payload = { id: randomUUID(), event, created_at: new Date().toISOString(), data };
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Event': event,
        'X-Webhook-Timestamp': timestamp,
        'X-Webhook-Signature': sign(timestamp, body, secret),
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(5_000),
    });
    return { delivered: response.ok, event, event_id: payload.id, status: response.status };
  } catch {
    return { delivered: false, event, event_id: payload.id, error: 'The webhook address did not respond.' };
  }
}
