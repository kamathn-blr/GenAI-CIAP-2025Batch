import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getServerCookieOptions,
  getSupabaseConfig,
  isSupabaseConfigured,
} from '@/lib/supabase/config';

const protectedPrefixes = ['/classroom', '/faculty', '/admin', '/profile'];

function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `connect-src 'self' https://*.supabase.co${isDev ? ' ws: wss:' : ''}`,
  ].join('; ');
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  if (!isSupabaseConfigured() || request.nextUrl.pathname.startsWith('/auth/callback')) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const { url, key } = getSupabaseConfig();

  const supabase = createServerClient(url, key, {
    cookieOptions: getServerCookieOptions(),
    cookies: {
      encode: 'tokens-only',
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        if (headers) {
          Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = protectedPrefixes.some(
    prefix => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtected && !user) {
    const loginUrl = new URL('/login', request.url);
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      loginUrl.searchParams.set('error', 'admin_required');
    } else if (pathname === '/faculty' || pathname.startsWith('/faculty/')) {
      loginUrl.searchParams.set('error', 'faculty_required');
    } else {
      loginUrl.searchParams.set('next', pathname);
      loginUrl.searchParams.set('error', 'auth_required');
    }
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set('Content-Security-Policy', csp);
    return redirectRes;
  }

  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
