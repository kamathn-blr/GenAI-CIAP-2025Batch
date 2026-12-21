import crypto from 'crypto';
import { db } from '../config/db.js';
import { verifyToken } from '../utils/token.js';

export function requireApiKey(requiredScope = 'read') {
  return async (req, res, next) => {
    try {
      let key = req.headers['x-api-key'];
      const authHeader = req.headers.authorization;
      if (!key && authHeader && authHeader.startsWith('Bearer bs_live_')) {
        key = authHeader.substring(7);
      }

      if (key) {
        const keyHash = crypto.createHash('sha256').update(key).digest('hex');
        const apiKeyRecord = await db.collection('api_keys').findOne({ key_hash: keyHash, is_active: true });

        if (!apiKeyRecord) {
          return res.status(401).json({
            success: false,
            error: 'Invalid or revoked API key.',
          });
        }

        if (apiKeyRecord.expires_at && new Date(apiKeyRecord.expires_at) < new Date()) {
          return res.status(401).json({
            success: false,
            error: 'API key has expired.',
          });
        }

        const scopes = apiKeyRecord.scopes || [];
        if (requiredScope && !scopes.includes(requiredScope) && !scopes.includes('*')) {
          return res.status(403).json({
            success: false,
            error: `Insufficient API key permissions. Required scope: '${requiredScope}'.`,
          });
        }

        db.collection('api_keys').update(apiKeyRecord.id, { last_used_at: new Date().toISOString() }).catch(() => {});

        req.apiKey = apiKeyRecord;
        return next();
      }

      // Check if authenticated via student session JWT Bearer token
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        const decoded = verifyToken(token);
        if (decoded && decoded.id) {
          const student = await db.collection('profiles').findById(decoded.id);
          if (student && !student.is_banned) {
            req.user = student;
            req.apiKey = { user_id: student.id, scopes: ['*'] };
            return next();
          }
        }
      }

      return res.status(401).json({
        success: false,
        error: 'Missing API Key. Provide via X-API-Key header or Authorization: Bearer bs_live_...',
      });
    } catch (err) {
      next(err);
    }
  };
}

export const authenticateApiKeyOrJwt = requireApiKey();