import { createClient } from '@supabase/supabase-js';
import { config } from './env.js';

let supabaseClient = null;

if (config.nodeEnv === 'test' && process.env.FORCE_SUPABASE_TEST !== 'true') {
  // In test mode, use the local mock/store so integration tests execute fast and offline
  console.log('[Supabase] Test environment active. Using local integration data store.');
} else if (config.supabaseUrl) {
  if (!config.supabaseUrl.startsWith('https://')) {
    throw new Error('SUPABASE_URL must be a valid HTTPS project URL.');
  }

  if (!config.supabaseServiceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required by the BrainSync Express backend. Do not use the anon/publishable key here.');
  }

  try {
    supabaseClient = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (url, options = {}) => fetch(url, {
          ...options,
          signal: options.signal || AbortSignal.timeout(10000),
        }),
      },
    });
    console.log('[Supabase] Service-role client configured.');
  } catch (err) {
    throw new Error(`Unable to configure Supabase client: ${err.message}`);
  }
} else if (config.nodeEnv === 'production') {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.');
} else {
  console.warn('[Supabase] No cloud database configured. Local JSON storage is enabled for development only.');
}

export const supabase = supabaseClient;
export const supabaseAdmin = supabaseClient;
export const isSupabaseLive = Boolean(supabaseClient);

/**
 * Creates a fresh, ephemeral Supabase client for auth OTP/recovery calls so
 * user-scoped sessions from verifyOtp never mutate the shared service-role client.
 */
export function createRecoveryAuthClient() {
  if (!supabaseClient) return null;
  return createClient(config.supabaseUrl, config.supabaseServiceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (url, options = {}) => fetch(url, {
        ...options,
        signal: options.signal || AbortSignal.timeout(10000),
      }),
    },
  });
}
