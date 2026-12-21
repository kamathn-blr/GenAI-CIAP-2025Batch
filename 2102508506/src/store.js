// Tiny KV store. Uses Upstash Redis (REST) when configured, otherwise memory
// (+ a local JSON file when not running on Vercel) so local dev survives restarts.
const fs = require('fs');
const path = require('path');

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const useRedis = Boolean(URL_ && TOKEN);
const onVercel = Boolean(process.env.VERCEL);
const FILE = path.join(process.cwd(), '.data.json');

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(`Redis: ${j.error}`);
  return j.result;
}

// ---- memory backend ----
const mem = { kv: new Map(), sets: new Map(), exp: new Map() };
if (!useRedis && !onVercel) {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    mem.kv = new Map(Object.entries(raw.kv || {}));
    mem.sets = new Map(Object.entries(raw.sets || {}).map(([k, v]) => [k, new Set(v)]));
  } catch (_) { /* fresh start */ }
}
function persist() {
  if (useRedis || onVercel) return;
  try {
    fs.writeFileSync(FILE, JSON.stringify({
      kv: Object.fromEntries(mem.kv),
      sets: Object.fromEntries([...mem.sets].map(([k, v]) => [k, [...v]])),
    }));
  } catch (_) { /* ignore */ }
}
function alive(key) {
  const e = mem.exp.get(key);
  if (e && e < Date.now()) { mem.kv.delete(key); mem.exp.delete(key); return false; }
  return true;
}

const store = {
  backend: useRedis ? 'redis' : 'memory',

  async get(key) {
    if (useRedis) {
      const v = await redis(['GET', key]);
      return v == null ? null : JSON.parse(v);
    }
    return alive(key) && mem.kv.has(key) ? JSON.parse(mem.kv.get(key)) : null;
  },

  async set(key, value, ttlSec) {
    const s = JSON.stringify(value);
    if (useRedis) return redis(ttlSec ? ['SET', key, s, 'EX', ttlSec] : ['SET', key, s]);
    mem.kv.set(key, s);
    if (ttlSec) mem.exp.set(key, Date.now() + ttlSec * 1000);
    persist();
  },

  async del(key) {
    if (useRedis) return redis(['DEL', key]);
    mem.kv.delete(key); persist();
  },

  async sadd(key, member) {
    if (useRedis) return redis(['SADD', key, member]);
    if (!mem.sets.has(key)) mem.sets.set(key, new Set());
    mem.sets.get(key).add(member); persist();
  },

  async srem(key, member) {
    if (useRedis) return redis(['SREM', key, member]);
    mem.sets.get(key)?.delete(member); persist();
  },

  async smembers(key) {
    if (useRedis) return (await redis(['SMEMBERS', key])) || [];
    return [...(mem.sets.get(key) || [])];
  },

  // fixed-window counter; returns new count
  async incrWindow(key, ttlSec) {
    if (useRedis) {
      const n = await redis(['INCR', key]);
      if (n === 1) await redis(['EXPIRE', key, String(ttlSec)]);
      return n;
    }
    const cur = alive(key) && mem.kv.has(key) ? JSON.parse(mem.kv.get(key)) : 0;
    mem.kv.set(key, JSON.stringify(cur + 1));
    if (cur === 0) mem.exp.set(key, Date.now() + ttlSec * 1000);
    return cur + 1;
  },
};

module.exports = store;
