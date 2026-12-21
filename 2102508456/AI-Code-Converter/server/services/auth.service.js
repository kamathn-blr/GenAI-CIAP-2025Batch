const crypto = require('crypto');
const mongoose = require('mongoose');
const config = require('../config');
const { ensureDbConnection } = require('../config/database');

const apiKeySchema = new mongoose.Schema(
  {
    keyId: { type: String, required: true, unique: true, index: true },
    keyHash: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

function getApiKeyModel() {
  return mongoose.models.ApiKey || mongoose.model('ApiKey', apiKeySchema);
}

class AuthService {
  constructor() {
    this.keyStore = new Map(); // keyHash -> { id, keyHash, name, createdAt, lastUsedAt, active }
    this.initDefaultKeys();
  }

  hashKey(apiKey) {
    return crypto
      .createHash('sha256')
      .update(apiKey + config.auth.salt)
      .digest('hex');
  }

  initDefaultKeys() {
    if (config.auth.defaultKey) {
      const defaultHash = this.hashKey(config.auth.defaultKey);
      this.keyStore.set(defaultHash, {
        id: 'key_default_dev',
        keyHash: defaultHash,
        name: 'Default Development Key',
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        active: true,
      });
    }
  }

  async generateApiKey(name = 'External API Consumer') {
    const rawKey = `acc_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = this.hashKey(rawKey);
    const keyId = `key_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date();

    const record = {
      id: keyId,
      keyHash,
      name,
      createdAt: createdAt.toISOString(),
      lastUsedAt: null,
      active: true,
    };

    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ApiKeyModel = getApiKeyModel();
        await ApiKeyModel.create({
          keyId,
          keyHash,
          name,
          active: true,
          createdAt,
          lastUsedAt: null,
        });
      } catch (err) {
        console.warn('[AuthService] Failed to persist API key to MongoDB, using in-memory:', err.message);
      }
    }

    this.keyStore.set(keyHash, record);

    return {
      keyId,
      apiKey: rawKey, // Returned once upon creation; never stored in plaintext
      name,
      createdAt: record.createdAt,
    };
  }

  async validateApiKey(providedKey) {
    if (!providedKey || typeof providedKey !== 'string') {
      return { valid: false, reason: 'API key is missing or not a string.' };
    }

    const cleanKey = providedKey.trim().replace(/^Bearer\s+/i, '');
    if (!cleanKey) {
      return { valid: false, reason: 'API key is empty.' };
    }

    const hash = this.hashKey(cleanKey);

    let record = this.keyStore.get(hash);
    if (record) {
      if (!record.active) {
        return { valid: false, reason: 'Invalid or inactive API key.' };
      }
      record.lastUsedAt = new Date().toISOString();
      if (record.id !== 'key_default_dev') {
        const { connected } = await ensureDbConnection();
        if (connected) {
          getApiKeyModel()
            .updateOne({ keyHash: hash }, { $set: { lastUsedAt: new Date() } })
            .catch(() => {});
        }
      }
      return { valid: true, client: record };
    }

    // Check MongoDB for keys created in other serverless instances or before cold start
    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ApiKeyModel = getApiKeyModel();
        const doc = await ApiKeyModel.findOne({ keyHash: hash, active: true }).lean();
        if (doc) {
          const now = new Date();
          ApiKeyModel.updateOne({ _id: doc._id }, { $set: { lastUsedAt: now } }).catch(() => {});
          record = {
            id: doc.keyId,
            keyHash: doc.keyHash,
            name: doc.name,
            createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
            lastUsedAt: now.toISOString(),
            active: doc.active,
          };
          this.keyStore.set(hash, record);
          return { valid: true, client: record };
        }
      } catch (err) {
        console.warn('[AuthService] MongoDB key lookup failed:', err.message);
      }
    }

    return { valid: false, reason: 'Invalid or inactive API key.' };
  }

  async listKeys() {
    const merged = new Map();

    for (const k of this.keyStore.values()) {
      merged.set(k.id, {
        id: k.id,
        name: k.name,
        createdAt: k.createdAt,
        lastUsedAt: k.lastUsedAt,
        active: k.active,
      });
    }

    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ApiKeyModel = getApiKeyModel();
        const docs = await ApiKeyModel.find({}, { keyHash: 0 }).sort({ createdAt: -1 }).lean();
        for (const doc of docs) {
          merged.set(doc.keyId, {
            id: doc.keyId,
            name: doc.name,
            createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
            lastUsedAt: doc.lastUsedAt instanceof Date ? doc.lastUsedAt.toISOString() : doc.lastUsedAt,
            active: doc.active,
          });
        }
      } catch (err) {
        console.warn('[AuthService] MongoDB key listing failed, using in-memory:', err.message);
      }
    }

    return Array.from(merged.values());
  }

  /**
   * Create a short-lived HMAC-SHA256 signed session token for first-party Web UI clients
   */
  createSessionToken(ttlMs = 15 * 60 * 1000) {
    const payloadObj = {
      type: 'web-session',
      iat: Date.now(),
      exp: Date.now() + ttlMs,
      nonce: crypto.randomBytes(8).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', config.auth.sessionSecret)
      .update(payloadB64)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  /**
   * Verify an HMAC-SHA256 signed Web UI session token using constant-time comparison
   */
  verifySessionToken(token) {
    if (!token || typeof token !== 'string') {
      return { valid: false, reason: 'Missing session token.' };
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
      return { valid: false, reason: 'Malformed session token.' };
    }
    const [payloadB64, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', config.auth.sessionSecret)
      .update(payloadB64)
      .digest('base64url');

    const providedBuf = Buffer.from(providedSig);
    const expectedBuf = Buffer.from(expectedSig);
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: false, reason: 'Invalid session signature.' };
    }

    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (payload.type !== 'web-session' || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
        return { valid: false, reason: 'Session token expired.' };
      }
      return { valid: true, session: payload };
    } catch {
      return { valid: false, reason: 'Corrupt session payload.' };
    }
  }
}

module.exports = new AuthService();
