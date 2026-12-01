import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          cookies.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { pathname } = request.nextUrl;
  const protectedPaths = ['/dashboard', '/api/tasks'];
  const isProtected = protectedPaths.some((p) => pathname.startsWith(p));
  if (!isProtected) return response;

  const { data: { user }, error } = await supabase.auth.getUser();
  if (!user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect_to', pathname);
    return NextResponse.redirect(loginUrl);
  }
  // Attach user id for downstream if needed
  response.headers.set('x-user-id', user.id);
  return response;
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/tasks/:path*'],
};
