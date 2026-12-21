import { NextResponse } from 'next/server.js';
import { getUserById, listUserHistory, deleteUserAccount, isDatabaseConfigured } from '../../../../lib/db.js';
import { verifySessionToken, SESSION_COOKIE_NAME } from '../../../../lib/session.js';
import { checkDistributedRateLimit } from '../../../../lib/rate-limit.js';

function getSessionUser(request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const prefix = `${SESSION_COOKIE_NAME}=`;
  const match = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(prefix));
  const token = match ? decodeURIComponent(match.slice(prefix.length)) : '';
  return verifySessionToken(token);
}

/**
 * GET /api/auth/account
 * Exports the authenticated user's profile and saved conversion history as JSON.
 */
export async function GET(request) {
  const sessionUser = getSessionUser(request);
  if (!sessionUser?.sub) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401 });
  }

  if (!(await isDatabaseConfigured())) {
    return NextResponse.json({ ok: false, error: 'Database is not configured.' }, { status: 503 });
  }

  const profile = await getUserById(sessionUser.sub);
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Account not found.' }, { status: 404 });
  }

  const history = await listUserHistory(sessionUser.sub, 20);
  return NextResponse.json(
    {
      ok: true,
      exportedAt: new Date().toISOString(),
      user: profile,
      history,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * DELETE /api/auth/account
 * Permanently deletes the authenticated user's account and conversion history.
 */
export async function DELETE(request) {
  const rl = await checkDistributedRateLimit(request, {
    limit: 5,
    windowMs: 60 * 60 * 1000,
    keyPrefix: 'account-delete:',
  });
  if (!rl.allowed) return rl.response;

  const sessionUser = getSessionUser(request);
  if (!sessionUser?.sub) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401 });
  }

  if (!(await isDatabaseConfigured())) {
    return NextResponse.json({ ok: false, error: 'Database is not configured.' }, { status: 503 });
  }

  await deleteUserAccount(sessionUser.sub);

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
