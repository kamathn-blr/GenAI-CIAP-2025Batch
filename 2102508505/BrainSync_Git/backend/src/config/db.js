import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { supabase } from './supabase.js';
import { config } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, '../../data/brainsync_db.json');
const allowLocalStore = config.nodeEnv !== 'production' && !supabase;

if (allowLocalStore && !fs.existsSync(path.dirname(DB_PATH))) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

let localCache = null;

function emptyStore() {
  return {
    profiles: [], groups: [], group_members: [], resources: [], resource_votes: [],
    chat_messages: [], discussions: [], discussion_replies: [], study_sessions: [],
    session_rsvps: [], api_keys: [], webhooks: [], webhook_deliveries: [],
  };
}

function readStore() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.users && (!parsed.profiles || parsed.profiles.length === 0)) {
        parsed.profiles = parsed.users;
      }
      return { ...emptyStore(), ...parsed };
    }
  } catch (err) {
    throw new Error(`[DB] Local development database could not be read: ${err.message}`);
  }
  return emptyStore();
}

function writeStore(data) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
    localCache = data;
  } catch (err) {
    throw new Error(`[DB] Local development database could not be written: ${err.message}`);
  }
}

function getLocalStore() {
  if (!allowLocalStore) {
    throw new Error('[DB] Local storage is disabled. Configure Supabase for this environment.');
  }
  if (!localCache) localCache = readStore();
  return localCache;
}

function throwSupabaseError(operation, table, error) {
  const wrapped = new Error(`[Supabase] ${operation} on ${table} failed: ${error.message || 'Unknown database error'}`);
  wrapped.code = error.code;
  wrapped.statusCode = error.status || 500;
  throw wrapped;
}

export const db = {
  async ping() {
    if (supabase) {
      const { error } = await supabase.from('profiles').select('id').limit(1);
      if (error) throwSupabaseError('HEALTH CHECK', 'profiles', error);
      return true;
    }
    getLocalStore();
    return true;
  },

  collection(name) {
    return {
      async find(filter = {}) {
        if (supabase) {
          let query = supabase.from(name).select('*');
          for (const [key, value] of Object.entries(filter)) {
            if (value !== undefined && value !== null) query = query.eq(key, value);
          }
          const { data, error } = await query;
          if (error) throwSupabaseError('SELECT', name, error);
          return Array.isArray(data) ? data : [];
        }

        const items = getLocalStore()[name] || [];
        return items.filter((item) => Object.entries(filter).every(([key, value]) => value === undefined || value === null || item[key] === value));
      },

      async findById(id) {
        if (supabase) {
          const { data, error } = await supabase.from(name).select('*').eq('id', id).maybeSingle();
          if (error) throwSupabaseError('SELECT BY ID', name, error);
          return data || null;
        }
        return (getLocalStore()[name] || []).find((item) => item.id === id) || null;
      },

      async findOne(filter = {}) {
        const results = await this.find(filter);
        return results[0] || null;
      },

      async create(doc) {
        const record = {
          ...doc,
          id: doc.id || crypto.randomUUID(),
          created_at: doc.created_at || new Date().toISOString(),
        };

        if (supabase) {
          const { data, error } = await supabase.from(name).insert([record]).select().maybeSingle();
          if (error) throwSupabaseError('INSERT', name, error);
          if (!data) throw new Error(`[Supabase] INSERT on ${name} returned no record.`);
          return data;
        }

        const store = getLocalStore();
        if (!store[name]) store[name] = [];
        store[name].push(record);
        writeStore(store);
        return record;
      },

      async update(id, updates) {
        const updatedFields = { ...updates, updated_at: new Date().toISOString() };
        if (supabase) {
          const { data, error } = await supabase.from(name).update(updatedFields).eq('id', id).select().maybeSingle();
          if (error) throwSupabaseError('UPDATE', name, error);
          return data || null;
        }

        const store = getLocalStore();
        const items = store[name] || [];
        const index = items.findIndex((item) => item.id === id);
        if (index < 0) return null;
        items[index] = { ...items[index], ...updatedFields };
        writeStore(store);
        return items[index];
      },

      async delete(id) {
        if (supabase) {
          const { error } = await supabase.from(name).delete().eq('id', id);
          if (error) throwSupabaseError('DELETE', name, error);
          return true;
        }

        const store = getLocalStore();
        if (store[name]) {
          store[name] = store[name].filter((item) => item.id !== id);
          writeStore(store);
        }
        return true;
      },

      async count(filter = {}) {
        return (await this.find(filter)).length;
      },

      async insert(doc) {
        return this.create(doc);
      },
    };
  },

  table(name) {
    const tableName = name === 'users' ? 'profiles' : name;
    return this.collection(tableName);
  },
};
