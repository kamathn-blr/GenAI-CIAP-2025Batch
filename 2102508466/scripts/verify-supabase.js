#!/usr/bin/env node
// Secret-safe live check for the Supabase REST database connection.
// Loads local .env without printing any values, then creates, reads, and deletes
// one temporary app_kv row using the server-only service role key.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function loadLocalEnv() {
  const filename = path.join(process.cwd(), '.env');
  if (!fs.existsSync(filename)) return;
  for (const line of fs.readFileSync(filename, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

async function main() {
  loadLocalEnv();
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const missing = [!url && 'SUPABASE_URL', !key && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean);
  if (missing.length) {
    console.error(`FAIL: missing configuration: ${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const projectRef = new URL(url).hostname.split('.')[0];
  if (projectRef !== 'oipmxwrwtbzcqafzpoiq') {
    console.error('FAIL: SUPABASE_URL does not point to the configured NutriMate project. No database writes were attempted.');
    process.exitCode = 1;
    return;
  }

  const request = async (method, query, body) => {
    const response = await fetch(`${url}/rest/v1/${query}`, {
      method,
      headers: { apikey: key, ...(key.split('.').length === 3 ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(method === 'POST' ? { Prefer: 'return=representation' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10000)
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const reason = response.status === 401
        ? 'service key rejected; use the project Secret API key or legacy service_role JWT'
        : 'check the project URL and applied schema';
      throw new Error(`Supabase REST returned HTTP ${response.status}; ${reason}.`);
    }
    return data;
  };

  const keyName = `integration-check:${crypto.randomUUID()}`;
  const marker = crypto.randomUUID();
  let wrote = false;
  try {
    const requiredTables = ['profiles', 'dietary_preferences', 'meal_plans', 'meal_logs', 'progress_logs', 'chat_history', 'shopping_lists', 'api_keys', 'webhook_configurations', 'webhook_logs', 'app_kv', 'rate_limit_counters'];
    for (const table of requiredTables) await request('GET', `${table}?select=*&limit=0`);
    console.log(`PASS: all ${requiredTables.length} required tables are accessible in the configured Supabase project.`);
    await request('POST', 'app_kv?on_conflict=key', [{ key: keyName, value: { marker }, updated_at: new Date().toISOString() }]);
    wrote = true;
    const rows = await request('GET', `app_kv?key=eq.${encodeURIComponent(keyName)}&select=value&limit=1`);
    if (rows?.[0]?.value?.marker !== marker) throw new Error('Supabase read-after-write did not return the probe value.');
    console.log('PASS: Supabase PostgreSQL write and read succeeded.');
  } finally {
    if (wrote) {
      await request('DELETE', `app_kv?key=eq.${encodeURIComponent(keyName)}`);
      console.log('PASS: temporary verification row was deleted.');
    }
  }
}

main().catch(error => {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
});
