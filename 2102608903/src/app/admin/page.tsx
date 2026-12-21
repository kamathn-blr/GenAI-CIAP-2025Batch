import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { updateCourseStatusAction, updateUserRoleAction } from './actions';

export default async function AdminPage() {
  await requireRole(['admin'], '/admin');
  const supabase = await createClient();

  const [{ data: courses }, { data: users }, { data: audits }] = await Promise.all([
    supabase
      .from('courses')
      .select('id, title, category, status, lessons(id)')
      .order('created_at', { ascending: false }),
    supabase
      .from('user_roles')
      .select('user_id, role, suspended_at, profiles(display_name)')
      .order('created_at', { ascending: true }),
    supabase
      .from('audit_events')
      .select('id, action, target_type, target_id, created_at')
      .order('created_at', { ascending: false })
      .limit(15),
  ]);

  return (
    <section className="section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">ADMINISTRATOR CONSOLE</p>
          <h1 className="page-title">Publication &amp; Access</h1>
          <p className="lead">
            Approve pending courses, manage user roles and suspensions, and review audit events.
          </p>
        </div>
        <Link className="button secondary" href="/classroom">
          Back to classroom
        </Link>
      </div>

      <div className="workspace-block">
        <h2>Courses ({courses?.length ?? 0})</h2>
        <div className="admin-list">
          {(courses ?? []).map(course => (
            <div key={course.id} className="admin-row">
              <div>
                <strong>{course.title}</strong>
                <div className="small">
                  {course.category} · {course.lessons?.length ?? 0} lessons · Status:{' '}
                  <strong>{course.status}</strong>
                </div>
              </div>
              <div className="admin-actions">
                {course.status !== 'published' && (
                  <form action={updateCourseStatusAction}>
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="status" value="published" />
                    <button type="submit" className="button">
                      Publish
                    </button>
                  </form>
                )}
                {course.status !== 'archived' && (
                  <form action={updateCourseStatusAction}>
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="status" value="archived" />
                    <button type="submit" className="button secondary">
                      Archive
                    </button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="workspace-block">
        <h2>Users &amp; Roles ({users?.length ?? 0})</h2>
        <div className="admin-list">
          {(users ?? []).map(u => {
            const profileObj = Array.isArray(u.profiles) ? u.profiles[0] : u.profiles;
            const name = profileObj?.display_name ?? u.user_id.slice(0, 8);
            const isSuspended = Boolean(u.suspended_at);
            return (
              <form key={u.user_id} action={updateUserRoleAction} className="admin-row">
                <div>
                  <strong>{name}</strong>
                  <div className="small">
                    ID: {u.user_id.slice(0, 8)}… · {isSuspended ? 'Suspended' : 'Active'}
                  </div>
                </div>
                <div className="admin-actions">
                  <input type="hidden" name="userId" value={u.user_id} />
                  <select name="role" defaultValue={u.role} className="field-input">
                    <option value="student">student</option>
                    <option value="instructor">instructor</option>
                    <option value="admin">admin</option>
                  </select>
                  <select
                    name="suspended"
                    defaultValue={String(isSuspended)}
                    className="field-input"
                  >
                    <option value="false">Active</option>
                    <option value="true">Suspended</option>
                  </select>
                  <button type="submit" className="button secondary">
                    Save
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      </div>

      <div className="workspace-block">
        <h2>Recent audit events</h2>
        {!audits?.length ? (
          <p className="muted">No audit events recorded yet.</p>
        ) : (
          <ul className="audit-list">
            {audits.map(event => (
              <li key={event.id}>
                <code>{event.action}</code> · {event.target_type} ({event.target_id.slice(0, 8)}…) ·{' '}
                <span className="small">{new Date(event.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
