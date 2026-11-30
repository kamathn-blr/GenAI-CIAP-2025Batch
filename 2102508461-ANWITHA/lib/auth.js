// API key authentication (who are you?) and authorisation (what may you do?).
import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './http.js';

const digest = (value) => createHash('sha256').update(value).digest();

// API_KEYS looks like: web:fk_abc:generate+export+webhook,guest:fk_def:export
function loadKeys() {
  return (process.env.API_KEYS || '')
    .split(',')
    .map((entry) => {
      const [name, key, scopes] = entry.trim().split(':');
      return name && key && scopes ? { name, key, scopes: scopes.split('+') } : null;
    })
    .filter(Boolean);
}

export function requireApiKey(request, scope) {
  const keys = loadKeys();
  if (keys.length === 0) {
    throw new ApiError(503, 'server_not_configured', 'API_KEYS is not set on the server.');
  }

  const bearer = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  const provided = (request.headers.get('x-api-key') || bearer?.[1] || '').trim();
  if (!provided) {
    throw new ApiError(401, 'missing_api_key', 'Send your key in the X-API-Key header.');
  }

  const match = keys.find((item) => timingSafeEqual(digest(item.key), digest(provided)));
  if (!match) {
    throw new ApiError(401, 'invalid_api_key', 'The API key is not valid.');
  }
  if (!match.scopes.includes(scope)) {
    throw new ApiError(403, 'insufficient_permission', `This key does not have the "${scope}" permission.`);
  }
  return match;
}
