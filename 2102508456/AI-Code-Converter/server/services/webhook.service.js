const crypto = require('crypto');
const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const net = require('net');
const mongoose = require('mongoose');
const config = require('../config');
const { ensureDbConnection } = require('../config/database');

const webhookSchema = new mongoose.Schema(
  {
    webhookId: { type: String, required: true, unique: true, index: true },
    url: { type: String, required: true },
    secret: { type: String, required: true },
    eventTypes: { type: [String], default: ['conversion.completed'] },
    active: { type: Boolean, default: true, index: true },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);
webhookSchema.index({ active: 1, eventTypes: 1 });

const webhookDeliveryLogSchema = new mongoose.Schema(
  {
    targetId: { type: String, required: true, index: true },
    url: { type: String, required: true },
    event: { type: String, required: true },
    conversionId: { type: String, default: null },
    status: { type: Number, default: null },
    success: { type: Boolean, required: true },
    error: { type: String, default: null },
    durationMs: { type: Number, default: null },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

function getWebhookModel() {
  return mongoose.models.Webhook || mongoose.model('Webhook', webhookSchema);
}

function getWebhookLogModel() {
  return mongoose.models.WebhookDeliveryLog || mongoose.model('WebhookDeliveryLog', webhookDeliveryLogSchema);
}

class WebhookService {
  constructor() {
    this.webhooks = new Map(); // id -> { id, url, secret, createdAt, eventTypes, active }
    this.deliveryLogs = [];
    this.maxInMemoryLogs = 100;
    this.dnsLookup = (hostname, opts) => dns.lookup(hostname, opts);
  }

  /**
   * Checks whether a single IPv4 or IPv6 address is safe for outbound webhook delivery.
   * Blocks loopback, private, link-local, CGNAT, IPv6 ULA, and IPv4-mapped IPv6 addresses.
   */
  isSafeIp(ipAddress) {
    if (!ipAddress || typeof ipAddress !== 'string') {
      return { safe: false, reason: 'Invalid IP address.' };
    }

    const cleanIp = ipAddress.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
    const version = net.isIP(cleanIp);
    if (!version) {
      return { safe: false, reason: 'Unrecognized IP address format.' };
    }

    if (version === 4) {
      const octets = cleanIp.split('.').map(Number);
      const [o1, o2] = octets;

      if (o1 === 0) return { safe: false, reason: 'Unspecified IPv4 range (0.0.0.0/8) is not permitted.' };
      if (o1 === 127) return { safe: false, reason: 'Webhook URL cannot point to localhost or loopback.' };
      if (o1 === 10) return { safe: false, reason: 'Private IP addresses (10.0.0.0/8) are not permitted.' };
      if (o1 === 172 && o2 >= 16 && o2 <= 31) {
        return { safe: false, reason: 'Private IP addresses (172.16.0.0/12) are not permitted.' };
      }
      if (o1 === 192 && o2 === 168) {
        return { safe: false, reason: 'Private IP addresses (192.168.0.0/16) are not permitted.' };
      }
      if (o1 === 169 && o2 === 254) {
        return { safe: false, reason: 'Link-local addresses (169.254.0.0/16) are not permitted.' };
      }
      if (o1 === 100 && o2 >= 64 && o2 <= 127) {
        return { safe: false, reason: 'Shared CGNAT addresses (100.64.0.0/10) are not permitted.' };
      }
      if (o1 >= 224) {
        return { safe: false, reason: 'Multicast or reserved IPv4 addresses are not permitted.' };
      }
      return { safe: true };
    }

    // IPv6 checks
    if (cleanIp === '::' || cleanIp === '::1' || cleanIp === '0:0:0:0:0:0:0:1' || cleanIp === '0:0:0:0:0:0:0:0') {
      return { safe: false, reason: 'Webhook URL cannot point to IPv6 localhost or loopback.' };
    }

    // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (cleanIp.startsWith('::ffff:')) {
      const tail = cleanIp.slice(7);
      if (net.isIPv4(tail)) {
        return this.isSafeIp(tail);
      }
      const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return this.isSafeIp(ipv4);
      }
      return { safe: false, reason: 'IPv4-mapped IPv6 addresses are not permitted.' };
    }

    // IPv6 ULA (fc00::/7 -> fc.. or fd..)
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) {
      return { safe: false, reason: 'IPv6 Unique Local Addresses (fc00::/7) are not permitted.' };
    }

    // IPv6 Link-local (fe80::/10 -> fe80..febf)
    if (/^fe[89ab][0-9a-f]:/.test(cleanIp) || cleanIp.startsWith('fe80:')) {
      return { safe: false, reason: 'IPv6 link-local addresses (fe80::/10) are not permitted.' };
    }

    // IPv6 Multicast (ff00::/8)
    if (cleanIp.startsWith('ff')) {
      return { safe: false, reason: 'IPv6 multicast addresses are not permitted.' };
    }

    return { safe: true };
  }

  /**
   * SSRF Prevention (Synchronous): Checks URL syntax, protocol, hostnames, and literal IPs
   */
  isSafeUrl(urlString) {
    try {
      const parsed = new URL(urlString);

      // Must be http or https
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return { safe: false, reason: 'Protocol must be HTTP or HTTPS.' };
      }

      const rawHost = parsed.hostname.toLowerCase();
      const hostname = rawHost.replace(/^\[|\]$/g, '').replace(/\.+$/, '');

      // Block localhost and standard loopbacks
      if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
        return { safe: false, reason: 'Webhook URL cannot point to localhost or loopback.' };
      }

      // If literal IP (IPv4 or IPv6), validate via isSafeIp
      if (net.isIP(hostname)) {
        return this.isSafeIp(hostname);
      }

      // Block metadata and internal domain names
      if (hostname.endsWith('.internal') || hostname.endsWith('.local') || hostname === 'metadata.google.internal') {
        return { safe: false, reason: 'Internal cloud and private domain names are not permitted.' };
      }

      return { safe: true };
    } catch (e) {
      return { safe: false, reason: 'Invalid URL format.' };
    }
  }

  /**
   * SSRF Prevention (Async with DNS resolution): Protects against DNS rebinding and internal DNS records
   */
  async validateUrlSafety(urlString) {
    const basicCheck = this.isSafeUrl(urlString);
    if (!basicCheck.safe) {
      return basicCheck;
    }

    try {
      const parsed = new URL(urlString);
      const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');

      const literalFamily = net.isIP(hostname);
      if (literalFamily) {
        const ipCheck = this.isSafeIp(hostname);
        return ipCheck.safe
          ? { safe: true, resolvedIp: hostname, family: literalFamily, resolvedIps: [hostname] }
          : ipCheck;
      }

      const records = await this.dnsLookup(hostname, { all: true });
      if (!Array.isArray(records) || records.length === 0) {
        return { safe: false, reason: 'Webhook hostname did not resolve to any IP address.' };
      }

      for (const rec of records) {
        const ipCheck = this.isSafeIp(rec.address);
        if (!ipCheck.safe) {
          return {
            safe: false,
            reason: `Hostname resolved to unsafe IP (${rec.address}): ${ipCheck.reason}`,
          };
        }
      }

      const primary = records[0];
      return {
        safe: true,
        resolvedIp: primary.address,
        family: primary.family || net.isIP(primary.address),
        resolvedIps: records.map((r) => r.address),
      };
    } catch (err) {
      return { safe: false, reason: `DNS resolution failed for webhook hostname: ${err.message}` };
    }
  }

  /**
   * Register a new webhook endpoint (persists to MongoDB when configured, with in-memory fallback)
   */
  async registerWebhook({ url, secret, eventTypes = ['conversion.completed'] }) {
    if (!url) {
      throw new Error('Webhook URL is required.');
    }

    const safetyCheck = await this.validateUrlSafety(url);
    if (!safetyCheck.safe) {
      const error = new Error(`Unsafe webhook destination: ${safetyCheck.reason}`);
      error.statusCode = 400;
      throw error;
    }

    const id = `wh_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const webhookSecret = secret || crypto.randomBytes(24).toString('hex');
    const createdAt = new Date();

    const webhook = {
      id,
      url,
      secret: webhookSecret,
      eventTypes,
      createdAt: createdAt.toISOString(),
      active: true,
    };

    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const WebhookModel = getWebhookModel();
        await WebhookModel.create({
          webhookId: id,
          url,
          secret: webhookSecret,
          eventTypes,
          active: true,
          createdAt,
        });
      } catch (err) {
        console.warn('[WebhookService] Failed to persist webhook to MongoDB, using in-memory:', err.message);
      }
    }

    this.webhooks.set(id, webhook);

    return {
      id: webhook.id,
      url: webhook.url,
      secret: webhook.secret,
      eventTypes: webhook.eventTypes,
      createdAt: webhook.createdAt,
    };
  }

  /**
   * Compute HMAC-SHA256 signature for payload
   */
  createSignature(payloadString, secret) {
    return crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
  }

  /**
   * Record a webhook delivery log entry to MongoDB (when connected) and in-memory buffer
   */
  async recordDeliveryLog(entry, dbConnected) {
    this.deliveryLogs.unshift(entry);
    if (this.deliveryLogs.length > this.maxInMemoryLogs) {
      this.deliveryLogs.length = this.maxInMemoryLogs;
    }

    if (dbConnected) {
      try {
        const WebhookDeliveryLogModel = getWebhookLogModel();
        await WebhookDeliveryLogModel.create({
          ...entry,
          timestamp: entry.timestamp ? new Date(entry.timestamp) : new Date(),
        });
      } catch (err) {
        console.warn('[WebhookService] Failed to persist delivery log to MongoDB:', err.message);
      }
    }
  }

  /**
   * Dispatches an HTTP/HTTPS request pinned to the pre-validated IP address.
   * Eliminates DNS-rebinding TOCTOU while preserving Host header, TLS SNI, and certificate validation.
   * Does not follow HTTP redirects.
   */
  dispatchPinnedHttpRequest(urlString, { method = 'POST', headers = {}, body = '', timeoutMs = 6000, resolvedIp, family }) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(urlString);
      const isHttps = parsed.protocol === 'https:';
      const transport = isHttps ? https : http;
      const cleanHost = parsed.hostname.replace(/^\[|\]$/g, '');
      const pinnedIp = resolvedIp || (net.isIP(cleanHost) ? cleanHost : null);
      const pinnedFamily = family || (pinnedIp ? net.isIP(pinnedIp) : 4);

      if (!pinnedIp) {
        return reject(new Error('SSRF protection: No validated IP available for outbound connection.'));
      }

      const options = {
        protocol: parsed.protocol,
        hostname: cleanHost,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers: {
          ...headers,
          'Content-Length': Buffer.byteLength(body),
        },
        lookup: (hostname, opts, cb) => {
          const callback = typeof opts === 'function' ? opts : cb;
          const wantAll = typeof opts === 'object' && opts && opts.all;
          if (wantAll) {
            return callback(null, [{ address: pinnedIp, family: pinnedFamily }]);
          }
          return callback(null, pinnedIp, pinnedFamily);
        },
      };

      if (isHttps) {
        options.rejectUnauthorized = true;
        if (!net.isIP(cleanHost)) {
          options.servername = cleanHost;
        }
      }

      const req = transport.request(options, (res) => {
        // Drain response body so socket closes cleanly
        res.resume();
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            ok: res.statusCode >= 200 && res.statusCode < 300,
          });
        });
      });

      req.setTimeout(timeoutMs, () => {
        req.destroy(new Error(`Webhook request timed out after ${timeoutMs}ms`));
      });

      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
  }

  /**
   * Dispatch an event to all registered webhooks or a single custom url.
   * Awaits all delivery promises so serverless environments (e.g. Vercel) do not terminate early.
   */
  async triggerWebhook(event, data, customWebhookUrl = null) {
    const payload = {
      event,
      conversionId: data?.conversionId || null,
      status: data?.status || 'completed',
      timestamp: new Date().toISOString(),
      data,
    };

    const payloadString = JSON.stringify(payload);
    const targetsMap = new Map();

    if (customWebhookUrl) {
      const check = await this.validateUrlSafety(customWebhookUrl);
      if (check.safe) {
        targetsMap.set('ad_hoc', {
          id: 'ad_hoc',
          url: customWebhookUrl,
          secret: config.webhook.secret,
        });
      } else {
        console.warn(`[WebhookService] Skipping unsafe ad-hoc URL: ${check.reason}`);
      }
    }

    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const WebhookModel = getWebhookModel();
        const dbWebhooks = await WebhookModel.find({ active: true, eventTypes: event }).lean();
        for (const w of dbWebhooks) {
          targetsMap.set(w.webhookId, {
            id: w.webhookId,
            url: w.url,
            secret: w.secret,
            eventTypes: w.eventTypes,
            active: w.active,
          });
        }
      } catch (err) {
        console.warn('[WebhookService] Failed loading webhooks from MongoDB:', err.message);
      }
    }

    // Include in-memory registered webhooks (also supports local/test registrations)
    for (const webhook of this.webhooks.values()) {
      if (webhook.active && webhook.eventTypes.includes(event) && !targetsMap.has(webhook.id)) {
        targetsMap.set(webhook.id, webhook);
      }
    }

    const targets = Array.from(targetsMap.values());
    if (targets.length === 0) {
      return { dispatched: 0, succeeded: 0, failed: 0 };
    }

    const deliveryPromises = targets.map(async (target) => {
      const signature = this.createSignature(payloadString, target.secret);
      const startTime = Date.now();

      try {
        // Re-validate DNS & IP safety immediately before dispatch and pin socket to validated IP
        const preDispatchSafety = await this.validateUrlSafety(target.url);
        if (!preDispatchSafety.safe) {
          throw new Error(`SSRF protection blocked delivery: ${preDispatchSafety.reason}`);
        }

        const response = await this.dispatchPinnedHttpRequest(target.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Signature': `sha256=${signature}`,
            'X-Webhook-Event': event,
            'User-Agent': 'AI-Code-Converter-Webhook/1.0',
          },
          body: payloadString,
          timeoutMs: 6000,
          resolvedIp: preDispatchSafety.resolvedIp,
          family: preDispatchSafety.family,
        });

        const duration = Date.now() - startTime;

        const logEntry = {
          targetId: target.id,
          url: target.url,
          event,
          conversionId: payload.conversionId,
          status: response.status,
          success: response.ok,
          durationMs: duration,
          timestamp: new Date().toISOString(),
        };
        await this.recordDeliveryLog(logEntry, connected);
        return logEntry;
      } catch (err) {
        const duration = Date.now() - startTime;
        const logEntry = {
          targetId: target.id,
          url: target.url,
          event,
          conversionId: payload.conversionId,
          error: err.message,
          success: false,
          durationMs: duration,
          timestamp: new Date().toISOString(),
        };
        await this.recordDeliveryLog(logEntry, connected);
        return logEntry;
      }
    });

    const settled = await Promise.allSettled(deliveryPromises);
    let succeeded = 0;
    let failed = 0;
    for (const item of settled) {
      if (item.status === 'fulfilled' && item.value && item.value.success) {
        succeeded += 1;
      } else {
        failed += 1;
      }
    }

    return { dispatched: targets.length, succeeded, failed };
  }

  async listWebhooks() {
    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const WebhookModel = getWebhookModel();
        const docs = await WebhookModel.find({ active: true }).sort({ createdAt: -1 }).lean();
        return docs.map((w) => ({
          id: w.webhookId,
          url: w.url,
          eventTypes: w.eventTypes,
          createdAt: w.createdAt,
          active: w.active,
        }));
      } catch (err) {
        console.warn('[WebhookService] Failed listing webhooks from MongoDB, returning in-memory:', err.message);
      }
    }

    return Array.from(this.webhooks.values()).map((w) => ({
      id: w.id,
      url: w.url,
      eventTypes: w.eventTypes,
      createdAt: w.createdAt,
      active: w.active,
    }));
  }

  async getRecentLogs() {
    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const WebhookDeliveryLogModel = getWebhookLogModel();
        const docs = await WebhookDeliveryLogModel.find({}).sort({ timestamp: -1 }).limit(20).lean();
        return docs.map((d) => ({
          targetId: d.targetId,
          url: d.url,
          event: d.event,
          conversionId: d.conversionId,
          status: d.status,
          success: d.success,
          error: d.error,
          durationMs: d.durationMs,
          timestamp: d.timestamp,
        }));
      } catch (err) {
        console.warn('[WebhookService] Failed reading delivery logs from MongoDB, returning in-memory:', err.message);
      }
    }

    return this.deliveryLogs.slice(0, 20);
  }
}

module.exports = new WebhookService();
