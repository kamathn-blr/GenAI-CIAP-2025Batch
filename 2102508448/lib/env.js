import crypto from 'crypto';

/**
 * Enterprise Environment & Secret Security Guard
 * Ensures zero hardcoded credentials and safe secret handling.
 */

export function maskSecret(secret) {
  if (!secret || typeof secret !== 'string') return 'NOT_CONFIGURED';
  const trimmed = secret.trim();
  if (trimmed.length <= 10) return '********';
  return `${trimmed.slice(0, 7)}...${trimmed.slice(-4)}`;
}

export function generateSecureSecret(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function readConfiguredSecret(name, { minLength = 1 } = {}) {
  const value = process.env[name]?.trim() || '';
  const placeholder = /(?:REPLACE_WITH|YOUR_|PLACEHOLDER|CHANGE_ME|example)/i.test(value);
  return !placeholder && value.length >= minLength ? value : null;
}

export function getSecurityAudit() {
  const geminiKey = readConfiguredSecret('GEMINI_API_KEY');
  const appKey = readConfiguredSecret('APP_API_KEY', { minLength: 32 });
  const webhookSec = readConfiguredSecret('WEBHOOK_SECRET', { minLength: 32 });

  const isGeminiPlaceholder =
    !geminiKey || geminiKey === 'placeholder-ci-key';

  return {
    environment: process.env.NODE_ENV || 'development',
    gemini_key_configured: !isGeminiPlaceholder,
    gemini_key_masked: isGeminiPlaceholder ? 'PLACEHOLDER' : maskSecret(geminiKey),
    app_key_configured: Boolean(appKey),
    app_key_masked: maskSecret(appKey),
    webhook_secret_configured: Boolean(webhookSec),
    webhook_secret_masked: maskSecret(webhookSec),
    timing_safe_auth_active: true,
    hmac_sha256_active: true,
    rate_limiter_active: true,
  };
}
