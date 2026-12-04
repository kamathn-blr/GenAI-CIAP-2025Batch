const supabase = require('./supabase');

function credentials({ accessToken, admin = false } = {}) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = admin ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_ANON_KEY;
  const name = admin ? 'SUPABASE_SERVICE_ROLE_KEY' : 'SUPABASE_ANON_KEY';
  if (!url || !key) throw Object.assign(new Error(`Supabase database access is unavailable. Configure SUPABASE_URL and ${name}.`), { status: 503 });
  if (!admin && !accessToken) throw Object.assign(new Error('A verified Supabase Auth session is required.'), { status: 401 });
  return { url, key, bearer: admin ? (supabase.isLegacyJwtKey(key) ? key : null) : accessToken };
}

async function request(table, params = {}, { accessToken, admin = false, method = 'GET', body, prefer } = {}) {
  const config = credentials({ accessToken, admin });
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${config.url}/rest/v1/${table}${query ? `?${query}` : ''}`, {
    method,
    headers: {
      apikey: config.key,
      ...(config.bearer ? { Authorization: `Bearer ${config.bearer}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(prefer ? { Prefer: prefer } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000)
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.message || data?.msg || data?.hint || 'Supabase database request failed.';
    const error = new Error(message);
    error.status = response.status === 401 || response.status === 403 ? response.status : response.status === 404 ? 503 : 502;
    throw error;
  }
  return data;
}

const select = (table, params, accessToken) => request(table, params, { accessToken });
const upsert = (table, rows, { accessToken, onConflict } = {}) => request(table, { ...(onConflict ? { on_conflict: onConflict } : {}) }, { method: 'POST', accessToken, body: rows, prefer: 'resolution=merge-duplicates,return=representation' });
const insert = (table, rows, accessToken) => request(table, {}, { method: 'POST', accessToken, body: rows, prefer: 'return=representation' });
const remove = (table, params, accessToken) => request(table, params, { method: 'DELETE', accessToken, prefer: 'return=minimal' });
const adminSelect = (table, params) => request(table, params, { admin: true });
const adminInsert = (table, rows) => request(table, {}, { method: 'POST', admin: true, body: rows, prefer: 'return=minimal' });

async function ping() {
  const rows = await adminSelect('app_kv', { select: 'key', limit: '1' });
  return Array.isArray(rows);
}

module.exports = { select, upsert, insert, remove, adminSelect, adminInsert, ping, credentials };
