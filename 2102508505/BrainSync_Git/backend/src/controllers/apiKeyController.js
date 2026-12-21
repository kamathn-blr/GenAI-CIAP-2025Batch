import crypto from 'crypto';
import { db } from '../config/db.js';

export const createApiKey = (req, res) => {
  const { name, scopes, expires_in_days } = req.body;

  if (!name || name.trim() === '') {
    return res.status(400).json({
      success: false,
      error: 'API key descriptive name is required (e.g., "Mobile App Integration").',
    });
  }

  // Generate 32-byte secure key with standard BrainSync prefix
  const rawSecret = crypto.randomBytes(24).toString('hex');
  const fullApiKey = `bs_live_${rawSecret}`;
  const keyPrefix = `bs_live_${rawSecret.substring(0, 8)}...`;
  const keyHash = crypto.createHash('sha256').update(fullApiKey).digest('hex');

  let expiresAt = null;
  if (expires_in_days && Number(expires_in_days) > 0) {
    expiresAt = new Date(Date.now() + Number(expires_in_days) * 86400000).toISOString();
  }

  const allowedScopes = ['read', 'write', '*'];
  const validScopes = Array.isArray(scopes) && scopes.length > 0
    ? scopes.filter((s) => allowedScopes.includes(s))
    : ['read', 'write'];

  const record = db.table('api_keys').insert({
    user_id: req.user.id,
    name: name.trim(),
    key_hash: keyHash,
    key_prefix: keyPrefix,
    scopes: validScopes,
    is_active: true,
    last_used_at: null,
    expires_at: expiresAt,
  });

  // Return the FULL API key ONLY ONCE at creation time
  res.status(201).json({
    success: true,
    message: 'API key generated successfully! Copy this key now; it will NEVER be displayed again.',
    apiKey: {
      id: record.id,
      name: record.name,
      key: fullApiKey, // Full raw token shown ONCE
      key_prefix: record.key_prefix,
      scopes: record.scopes,
      expires_at: record.expires_at,
      created_at: record.created_at,
    },
  });
};

export const getApiKeys = (req, res) => {
  const keys = db.table('api_keys').find(
    (k) => k.user_id === req.user.id || req.user.role === 'admin'
  );

  // Never return raw hashes or full keys
  const safeKeys = keys.map((k) => ({
    id: k.id,
    name: k.name,
    key_prefix: k.key_prefix,
    scopes: k.scopes,
    is_active: k.is_active,
    last_used_at: k.last_used_at,
    expires_at: k.expires_at,
    created_at: k.created_at,
  }));

  res.status(200).json({
    success: true,
    apiKeys: safeKeys,
  });
};

export const revokeApiKey = (req, res) => {
  const { id } = req.params;
  const key = db.table('api_keys').findById(id);

  if (!key) {
    return res.status(404).json({ success: false, error: 'API key not found.' });
  }

  if (key.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  db.table('api_keys').update(id, { is_active: false });

  res.status(200).json({
    success: true,
    message: 'API key has been revoked and can no longer be used.',
  });
};

export const deleteApiKey = (req, res) => {
  const { id } = req.params;
  const key = db.table('api_keys').findById(id);

  if (!key) {
    return res.status(404).json({ success: false, error: 'API key not found.' });
  }

  if (key.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Access denied.' });
  }

  db.table('api_keys').delete(id);

  res.status(200).json({
    success: true,
    message: 'API key permanently removed.',
  });
};

export default {
  createApiKey,
  getApiKeys,
  revokeApiKey,
  deleteApiKey,
};
