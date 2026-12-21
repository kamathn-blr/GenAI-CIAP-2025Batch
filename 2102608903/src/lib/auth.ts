import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type UserRole = 'student' | 'instructor' | 'admin';

export type SessionContext = {
  user: { id: string; email: string } | null;
  displayName: string | null;
  role: UserRole | null;
  suspended: boolean;
};

export async function getSessionContext(): Promise<SessionContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, displayName: null, role: null, suspended: false };
  }

  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role, suspended_at').eq('user_id', user.id).maybeSingle(),
  ]);

  if (!roleRow || roleRow.suspended_at !== null) {
    return { user: null, displayName: null, role: null, suspended: Boolean(roleRow?.suspended_at) };
  }

  return {
    user: { id: user.id, email: user.email ?? '' },
    displayName: profile?.display_name ?? 'Learner',
    role: roleRow.role as UserRole,
    suspended: false,
  };
}

export async function requireUser(nextPath = '/classroom') {
  const session = await getSessionContext();
  if (!session.user || !session.role) {
    if (nextPath === '/admin' || nextPath.startsWith('/admin/')) {
      redirect(`/login?error=${session.suspended ? 'suspended' : 'admin_required'}`);
    }
    if (nextPath === '/faculty' || nextPath.startsWith('/faculty/')) {
      redirect(`/login?error=${session.suspended ? 'suspended' : 'faculty_required'}`);
    }
    const reason = session.suspended ? '&error=suspended' : '';
    redirect(`/login?next=${encodeURIComponent(nextPath)}${reason}`);
  }
  return session as {
    user: { id: string; email: string };
    displayName: string;
    role: UserRole;
    suspended: false;
  };
}

export async function requireRole(allowed: UserRole[], nextPath = '/classroom') {
  const session = await requireUser(nextPath);
  if (!allowed.includes(session.role)) {
    const area = nextPath.startsWith('/admin')
      ? 'admin'
      : nextPath.startsWith('/faculty')
        ? 'faculty'
        : 'restricted';
    redirect(`/forbidden?from=${area}`);
  }
  return session;
}
