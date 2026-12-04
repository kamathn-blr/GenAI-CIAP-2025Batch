import { supabaseAdmin } from '../config/supabase.js';

export const isSupabaseConfigured = () => {
  return (
    Boolean(process.env.SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
    !process.env.SUPABASE_URL.includes('placeholder') &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('placeholder')
  );
};

// All 19 Required System Tables
export const ALL_19_TABLES = [
  'profiles',
  'groups',
  'group_members',
  'group_invitations',
  'group_join_requests',
  'resources',
  'resource_votes',
  'chat_messages',
  'discussions',
  'discussion_replies',
  'group_pomodoro_state',
  'study_sessions',
  'session_rsvps',
  'notifications',
  'reports',
  'audit_logs',
  'api_keys',
  'webhooks',
  'webhook_deliveries',
];

/**
 * Verify whether all 19 tables exist and are reachable in the Supabase PostgreSQL database
 */
export const verifyAllTables = async () => {
  if (!isSupabaseConfigured()) {
    return {
      connected: false,
      reason: 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY contains placeholder values.',
      tables: ALL_19_TABLES.map((table) => ({ table, status: 'pending_credentials' })),
    };
  }

  const results = [];
  for (const table of ALL_19_TABLES) {
    try {
      const { error } = await supabaseAdmin.from(table).select('*').limit(0);
      if (error) {
        results.push({ table, status: 'error', error: error.message, code: error.code });
      } else {
        results.push({ table, status: 'verified', code: '200_OK' });
      }
    } catch (err) {
      results.push({ table, status: 'unreachable', error: err.message });
    }
  }

  const allVerified = results.every((r) => r.status === 'verified');
  return {
    connected: allVerified,
    results,
  };
};

/**
 * Profiles / User Accounts Service
 */
export const profileService = {
  async getByEmail(email) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  async getById(id) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  async create(profile) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .insert([profile])
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async update(id, updates) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};

/**
 * Groups & Memberships Service
 */
export const groupService = {
  async list(filters = {}) {
    if (!isSupabaseConfigured()) return [];
    let query = supabaseAdmin.from('groups').select('*');
    if (filters.subject) query = query.eq('subject', filters.subject);
    if (filters.is_private !== undefined) query = query.eq('is_private', filters.is_private);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async getById(id) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('groups')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  },

  async create(group) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('groups')
      .insert([group])
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};

/**
 * Resources Service
 */
export const resourceService = {
  async list(filters = {}, pagination = { page: 1, limit: 10 }) {
    if (!isSupabaseConfigured()) return { data: [], total: 0 };
    const offset = (pagination.page - 1) * pagination.limit;
    let query = supabaseAdmin
      .from('resources')
      .select('*', { count: 'exact' });

    if (filters.group_id) query = query.eq('group_id', filters.group_id);
    if (filters.resource_type) query = query.eq('resource_type', filters.resource_type);
    if (filters.subject) query = query.eq('subject', filters.subject);

    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + pagination.limit - 1);

    const { data, count, error } = await query;
    if (error) throw error;
    return { data: data || [], total: count || 0 };
  },

  async create(resource) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('resources')
      .insert([resource])
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};

/**
 * Developer API Keys Service
 */
export const apiKeyService = {
  async getByHash(keyHash) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('api_keys')
      .select('*')
      .eq('key_hash', keyHash)
      .eq('is_active', true)
      .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  async create(keyRecord) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('api_keys')
      .insert([keyRecord])
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateLastUsed(id) {
    if (!isSupabaseConfigured()) return;
    await supabaseAdmin
      .from('api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', id);
  },
};

/**
 * Webhooks Service
 */
export const webhookServiceDb = {
  async listActiveByEvent(event) {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabaseAdmin
      .from('webhooks')
      .select('*')
      .eq('is_active', true)
      .contains('events', [event]);
    if (error) throw error;
    return data || [];
  },

  async logDelivery(delivery) {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabaseAdmin
      .from('webhook_deliveries')
      .insert([delivery])
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};

export default {
  isSupabaseConfigured,
  ALL_19_TABLES,
  verifyAllTables,
  profileService,
  groupService,
  resourceService,
  apiKeyService,
  webhookServiceDb,
};
