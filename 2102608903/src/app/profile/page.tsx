import Link from 'next/link';
import { DeleteAccountForm } from '@/components/delete-account-form';
import { ProfileForm } from '@/components/profile-form';
import { WebhookForm } from '@/components/webhook-form';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default async function ProfilePage() {
  const session = await requireUser('/profile');
  const supabase = await createClient();

  const [{ data: profile }, { data: enrollments }] = await Promise.all([
    supabase
      .from('profiles')
      .select('created_at')
      .eq('id', session.user.id)
      .maybeSingle(),
    supabase
      .from('enrollments')
      .select('id, lesson_progress(id)')
      .eq('student_id', session.user.id),
  ]);

  const enrolledCount = enrollments?.length ?? 0;
  const completedLessonsCount = (enrollments ?? []).reduce(
    (sum, e) => sum + (e.lesson_progress?.length ?? 0),
    0,
  );
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })
    : 'Active';

  return (
    <section className="section section-compact">
      <div className="profile-hero">
        <div className="profile-identity">
          <div className="profile-avatar" aria-hidden="true">
            {getInitials(session.displayName)}
          </div>
          <div>
            <p className="eyebrow">ACCOUNT PROFILE</p>
            <h1 className="page-title profile-title">{session.displayName}</h1>
            <div className="profile-submeta">
              <span>{session.user.email || 'Email not set'}</span>
              <span className="profile-badge">{session.role}</span>
              <span className="small muted">Member since {memberSince}</span>
            </div>
          </div>
        </div>
        <div className="workspace-links">
          <Link className="button secondary compact" href="/classroom">
            Back to classroom
          </Link>
          {(session.role === 'instructor' || session.role === 'admin') && (
            <Link className="button secondary compact" href="/faculty">
              Faculty
            </Link>
          )}
          {session.role === 'admin' && (
            <Link className="button secondary compact" href="/admin">
              Admin
            </Link>
          )}
        </div>
      </div>

      <div className="classroom-summary" aria-label="Account learning summary">
        <div className="summary-stat">
          <span className="small muted">Enrolled courses</span>
          <strong>{enrolledCount}</strong>
        </div>
        <div className="summary-stat">
          <span className="small muted">Lessons completed</span>
          <strong>{completedLessonsCount}</strong>
        </div>
        <div className="summary-stat">
          <span className="small muted">Account status</span>
          <strong>Active</strong>
        </div>
      </div>

      <div className="profile-grid">
        <section className="workspace-panel" aria-labelledby="profile-edit-title">
          <p className="eyebrow">PERSONAL DETAILS</p>
          <h2 id="profile-edit-title">Display name</h2>
          <p className="small">
            This name is shown across your classroom welcome banner and account menu.
          </p>
          <ProfileForm initialDisplayName={session.displayName} />
        </section>

        <section className="workspace-panel" aria-labelledby="profile-security-title">
          <p className="eyebrow">SECURITY &amp; ACCESS</p>
          <h2 id="profile-security-title">Account details</h2>
          <dl className="profile-meta">
            <div>
              <dt className="small muted">Email address</dt>
              <dd>{session.user.email || 'Not set'}</dd>
            </div>
            <div>
              <dt className="small muted">Role</dt>
              <dd>
                <strong>
                  {session.role.charAt(0).toUpperCase() + session.role.slice(1)}
                </strong>
              </dd>
            </div>
          </dl>
          <div className="profile-actions">
            <Link className="button secondary compact" href="/reset-password">
              Change password
            </Link>
            <Link className="button compact" href="/classroom">
              Open classroom
            </Link>
          </div>
        </section>
      </div>

      {session.role === 'admin' && (
        <div className="workspace-block">
          <WebhookForm />
        </div>
      )}

      <div className="workspace-block">
        <DeleteAccountForm />
      </div>
    </section>
  );
}
