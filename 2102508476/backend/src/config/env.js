import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');

// Load .env from backend root if present, falling back to process.env
dotenv.config({ path: path.join(backendRoot, '.env') });
dotenv.config({ path: path.resolve(backendRoot, '../.env') });

const isVercel = Boolean(process.env.VERCEL);

// Ephemeral fallback secret for local dev only if SESSION_SECRET is unset
const fallbackSessionSecret = crypto
  .createHash('sha256')
  .update(`epce-dev-session-${backendRoot}`)
  .digest('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isVercel,
  port: Number(process.env.PORT) || 5001,
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  geminiFallbackModel: (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite').trim(),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  sessionSecret: (process.env.SESSION_SECRET || fallbackSessionSecret).trim(),
  staticApiKeys: (process.env.API_KEYS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databasePath:
    process.env.DATABASE_PATH ||
    (isVercel
      ? '/tmp/engineering-estimator.db'
      : path.join(backendRoot, 'data', 'engineering-estimator.db')),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 120,
  aiRateLimitMax: Number(process.env.AI_RATE_LIMIT_MAX) || 30,
  webhookTimeoutMs: Number(process.env.WEBHOOK_TIMEOUT_MS) || 5000,
  webhookMaxRetries: Number(process.env.WEBHOOK_MAX_RETRIES) || 3,
};

export function isGeminiConfigured() {
  return Boolean(
    env.geminiApiKey &&
      env.geminiApiKey !== 'your_gemini_api_key_here' &&
      env.geminiApiKey.length > 10
  );
}
