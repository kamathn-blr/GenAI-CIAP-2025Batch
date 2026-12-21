import dns from "dns";
import net from "net";

export const UNSAFE_WEBHOOK_URL_MESSAGE = "Webhook URL must be a public https address";

export class UnsafeWebhookUrlError extends Error {
  constructor(message = UNSAFE_WEBHOOK_URL_MESSAGE) {
    super(message);
    this.name = "UnsafeWebhookUrlError";
  }
}

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;

  // 0.0.0.0/8
  if (a === 0) return true;
  // 10.0.0.0/8
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;

  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split("%")[0];

  // ::1 or ::
  if (normalized === "::1" || normalized === "::") return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith("::ffff:")) {
    const v4 = normalized.slice("::ffff:".length);
    if (net.isIPv4(v4)) {
      return isPrivateOrReservedIPv4(v4);
    }
  }

  const firstHextet = normalized.split(":")[0];
  if (!firstHextet) return true;
  const val = parseInt(firstHextet, 16);
  if (Number.isNaN(val)) return true;

  // fc00::/7 (unique local: fc00..fdff)
  if (val >= 0xfc00 && val <= 0xfdff) return true;
  // fe80::/10 (link-local: fe80..febf)
  if (val >= 0xfe80 && val <= 0xfebf) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIPv4(ip);
  if (version === 6) return isPrivateOrReservedIPv6(ip);
  return true;
}

/**
 * Validates that a webhook URL is a public HTTPS address (or HTTP in non-production),
 * has no embedded credentials, does not target local/internal hostnames or private/reserved
 * IP ranges, and resolves via DNS to only public IP addresses.
 */
export async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UnsafeWebhookUrlError();
  }

  const allowHttp = process.env.NODE_ENV !== "production";
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new UnsafeWebhookUrlError();
  }

  if (parsed.username || parsed.password) {
    throw new UnsafeWebhookUrlError();
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new UnsafeWebhookUrlError();
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new UnsafeWebhookUrlError();
    }
    return parsed;
  }

  let records: dns.LookupAddress[];
  try {
    records = await dns.promises.lookup(hostname, { all: true });
  } catch {
    throw new UnsafeWebhookUrlError();
  }

  if (!records || records.length === 0) {
    throw new UnsafeWebhookUrlError();
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new UnsafeWebhookUrlError();
    }
  }

  return parsed;
}
