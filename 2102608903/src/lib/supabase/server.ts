import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getServerCookieOptions, getSupabaseConfig } from './config';

export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = getSupabaseConfig();

  return createServerClient(url, key, {
    cookieOptions: getServerCookieOptions(),
    cookies: {
      encode: 'tokens-only',
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is a no-op; proxy refreshes sessions.
        }
      },
    },
  });
}
