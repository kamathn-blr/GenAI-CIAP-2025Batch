import { env, isGeminiConfigured } from '../config/env.js';
import { getDb } from '../db/database.js';
import { getCatalogue } from '../data/componentCatalogue.js';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  generateApiKeyRecord,
  listApiKeyRecords,
  revokeApiKeyRecord,
} from '../middleware/auth.js';
import { createApiKeySchema } from '../utils/validators.js';
import { AppError } from '../utils/errors.js';

export function healthCheck(_req, res) {
  let dbStatus = 'ok';
  try {
    const db = getDb();
    db.prepare('SELECT 1 as ok').get();
  } catch {
    dbStatus = 'error';
  }

  return res.status(200).json({
    success: true,
    status: 'healthy',
    service: 'engineering-project-cost-estimator-api',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    checks: {
      database: dbStatus,
      geminiConfigured: isGeminiConfigured(),
      geminiModel: env.geminiModel,
    },
  });
}

export function initWebSession(req, res) {
  const origin = req.get('Origin');
  const originAllowed =
    (origin && (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin))) ||
    (env.nodeEnv === 'test' && !origin);
  if (!originAllowed) {
    throw new AppError(403, 'SESSION_ORIGIN_NOT_ALLOWED', 'A valid allowed Origin is required to create a web session.');
  }

  const token = createSessionToken();
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.status(200).json({
    success: true,
    data: {
      sessionActive: true,
      sessionToken: token,
      geminiConfigured: isGeminiConfigured(),
    },
  });
}

export function getComponentCatalogue(req, res) {
  const { domain, category } = req.query;
  const items = getCatalogue({ domain, category });
  return res.status(200).json({
    success: true,
    count: items.length,
    currency: 'INR',
    data: items,
  });
}

export function listKeys(_req, res, next) {
  try {
    const keys = listApiKeyRecords();
    return res.status(200).json({
      success: true,
      data: keys,
    });
  } catch (err) {
    return next(err);
  }
}

export function createKey(req, res, next) {
  try {
    const { name } = createApiKeySchema.parse(req.body);
    const created = generateApiKeyRecord(name);
    return res.status(201).json({
      success: true,
      message: 'Store this API key safely; it will not be shown in full again.',
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

export function revokeKey(req, res, next) {
  try {
    const revoked = revokeApiKeyRecord(req.params.id);
    if (!revoked) {
      throw new AppError(404, 'API_KEY_NOT_FOUND', 'API key not found.');
    }
    return res.status(200).json({
      success: true,
      message: 'API key revoked successfully',
    });
  } catch (err) {
    return next(err);
  }
}
