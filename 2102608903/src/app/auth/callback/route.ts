import { createServerClient } from '@supabase/ssr';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getServerCookieOptions,
  getSupabaseConfig,
  resolveConfiguredOrigin,
} from '@/lib/supabase/config';
import { getSafeRedirectPath } from '@/lib/validation';

export async function GET(request: NextRequest) {
  const { searchParams, origin: requestOrigin } = new URL(request.url);
  const origin = resolveConfiguredOrigin(requestOrigin);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const next = getSafeRedirectPath(searchParams.get('next'), '/classroom');

  const { url, key } = getSupabaseConfig();
  const successRedirect = NextResponse.redirect(`${origin}${next}`);

  const supabase = createServerClient(url, key, {
    cookieOptions: getServerCookieOptions(),
    cookies: {
      encode: 'tokens-only',
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => {
          successRedirect.cookies.set(name, value, options);
        });
        if (headers) {
          Object.entries(headers).forEach(([k, v]) =>
            successRedirect.headers.set(k, v),
          );
        }
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return successRedirect;
    }
    console.error('Auth callback code exchange failed:', error.message);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return successRedirect;
    }
    console.error('Auth callback OTP verify failed:', error.message);
  } else {
    const errDesc = searchParams.get('error_description') ?? searchParams.get('error');
    if (errDesc) {
      console.error('Auth callback error param:', errDesc);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
