import { createHmac } from "crypto";
import type { WebhookPayload, WebhookResult } from "./types";

/**
 * Validates whether a webhook URL is safe from SSRF attacks.
 * Blocks localhost, private IP ranges, link-local metadata addresses, and internal domains.
 */
export function validateWebhookUrl(rawUrl: string): {
  safe: boolean;
  reason?: string;
} {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { safe: false, reason: "Invalid webhook URL format" };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return {
      safe: false,
      reason: "Webhook URL must use https:// or http:// protocol",
    };
  }

  const hostname = url.hostname.toLowerCase();

  // Block localhost, local loopback, and internal domain names
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "0.0.0.0" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    return {
      safe: false,
      reason: "Targeting localhost or internal network hosts is strictly prohibited.",
    };
  }

  // Check IPv4 patterns
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = [
      parseInt(ipv4Match[1], 10),
      parseInt(ipv4Match[2], 10),
      parseInt(ipv4Match[3], 10),
      parseInt(ipv4Match[4], 10),
    ];

    if (octets.some((o) => o < 0 || o > 255)) {
      return { safe: false, reason: "Invalid IP address octets" };
    }

    const [o1, o2] = octets;

    // 0.0.0.0/8
    if (o1 === 0)
      return { safe: false, reason: "Reserved broadcast/unspecified IP address" };
    // 10.0.0.0/8 (Private Class A)
    if (o1 === 10)
      return { safe: false, reason: "Private IP address range (10.x.x.x)" };
    // 127.0.0.0/8 (Loopback)
    if (o1 === 127)
      return { safe: false, reason: "Loopback IP address (127.x.x.x)" };
    // 169.254.0.0/16 (Link-local / Cloud metadata, e.g., 169.254.169.254)
    if (o1 === 169 && o2 === 254)
      return {
        safe: false,
        reason: "Link-local cloud metadata address (169.254.x.x)",
      };
    // 172.16.0.0/12 (Private Class B: 172.16 - 172.31)
    if (o1 === 172 && o2 >= 16 && o2 <= 31)
      return {
        safe: false,
        reason: "Private IP address range (172.16-31.x.x)",
      };
    // 192.168.0.0/16 (Private Class C)
    if (o1 === 192 && o2 === 168)
      return {
        safe: false,
        reason: "Private IP address range (192.168.x.x)",
      };
    // 100.64.0.0/10 (Carrier grade NAT)
    if (o1 === 100 && o2 >= 64 && o2 <= 127)
      return { safe: false, reason: "Carrier-grade NAT shared address space" };
  }

  // Check IPv6 literal
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    const inner = hostname.slice(1, -1).toLowerCase();
    if (
      inner === "::1" ||
      inner === "::" ||
      inner.startsWith("fe80:") ||
      inner.startsWith("fc") ||
      inner.startsWith("fd")
    ) {
      return {
        safe: false,
        reason: "Internal or link-local IPv6 address space",
      };
    }
  }

  return { safe: true };
}

/**
 * Signs a payload string with HMAC-SHA256 using the WEBHOOK_SECRET.
 */
function signPayload(payload: string): string {
  const secret = process.env.WEBHOOK_SECRET ?? "default-secret";
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Dispatches a webhook POST to the given URL with a signed payload and SSRF protection.
 * Never throws — returns a WebhookResult indicating success/failure.
 */
export async function dispatchWebhook(
  webhookUrl: string,
  payload: WebhookPayload
): Promise<WebhookResult> {
  // Pre-flight SSRF check
  const ssrfCheck = validateWebhookUrl(webhookUrl);
  if (!ssrfCheck.safe) {
    return {
      delivered: false,
      error: `SSRF Blocked: ${ssrfCheck.reason}`,
    };
  }

  try {
    const body = JSON.stringify(payload);
    const signature = signPayload(body);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-codelens-signature": signature,
      },
      body,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    return {
      delivered: response.ok,
      statusCode: response.status,
    };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : "Unknown webhook error",
    };
  }
}
