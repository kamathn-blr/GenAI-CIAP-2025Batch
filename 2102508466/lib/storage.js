// Persistent user data store. Supabase is authoritative in production; the
// in-process adapter exists only to keep local development usable without keys.
const crypto = require('crypto');

const localStore = (globalThis.__nutriLocalStore ||= new Map());
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(supabaseUrl && serviceKey);

function requirePersistentConfig() {
  if (!configured && (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production')) {
    throw new Error('Supabase persistence is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }
}

async function request(path, options = {}) {
  if (!configured) {
    requirePersistentConfig();
    return null;
  }
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: serviceKey,
      ...(serviceKey.split('.').length === 3 ? { Authorization: `Bearer ${serviceKey}` } : {}),
      'Content-Type': 'application/json',
      ...options.headers
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase request failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function get(key) {
  if (!configured) { requirePersistentConfig(); return localStore.get(key) ?? null; }
  const rows = await request(`app_kv?key=eq.${encodeURIComponent(key)}&select=value,expires_at&limit=1`);
  const row = rows?.[0];
  if (!row) return null;
  if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
    await del(key);
    return null;
  }
  return row.value;
}

async function set(key, value, exSeconds = null) {
  if (!configured) {
    requirePersistentConfig();
    localStore.set(key, value);
    return true;
  }
  await request('app_kv?on_conflict=key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      key,
      value,
      expires_at: exSeconds ? new Date(Date.now() + exSeconds * 1000).toISOString() : null,
      updated_at: new Date().toISOString()
    })
  });
  return true;
}

async function del(key) {
  if (!configured) { requirePersistentConfig(); return localStore.delete(key); }
  await request(`app_kv?key=eq.${encodeURIComponent(key)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  return true;
}

async function list(prefix) {
  if (!configured) { requirePersistentConfig(); return [...localStore.entries()].filter(([key]) => key.startsWith(prefix)).map(([, value]) => value); }
  const escaped = prefix.replace(/[\\%_]/g, c => `\\${c}`);
  const rows = await request(`app_kv?key=like.${encodeURIComponent(`${escaped}*`)}&select=value,expires_at&order=updated_at.desc`);
  const now = Date.now();
  return (rows || []).filter(row => !row.expires_at || Date.parse(row.expires_at) > now).map(row => row.value);
}

async function checkRateLimit(identifier, limit = 10, windowSecs = 3600) {
  requirePersistentConfig();
  const bucket = Math.floor(Date.now() / (windowSecs * 1000));
  const key = `ratelimit:${crypto.createHash('sha256').update(String(identifier)).digest('hex')}:${bucket}`;
  if (configured) {
    const result = await request('rpc/increment_rate_limit', {
      method: 'POST',
      body: JSON.stringify({ counter_key: key, ttl_seconds: windowSecs })
    });
    const current = Number(result);
    return { allowed: current <= limit, remaining: Math.max(0, limit - current), reset: (bucket + 1) * windowSecs };
  }
  const current = (localStore.get(key) || 0) + 1;
  localStore.set(key, current);
  return { allowed: current <= limit, remaining: Math.max(0, limit - current), reset: (bucket + 1) * windowSecs };
}

async function ping() {
  if (!configured) return false;
  await request('app_kv?select=key&limit=1');
  return true;
}

module.exports = { get, set, del, list, checkRateLimit, ping, isConfigured: () => configured };
