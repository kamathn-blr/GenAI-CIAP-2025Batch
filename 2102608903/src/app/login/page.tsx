import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginAction } from '@/app/auth/actions';
import { AuthForm } from '@/components/auth-form';
import { getSessionContext } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getSafeRedirectPath, resolvePostLoginPath } from '@/lib/validation';

const errorMessages: Record<string, string> = {
  suspended: 'Your account is suspended. Contact an administrator.',
  auth_callback:
    'Your sign-in or password reset link is invalid, expired, or was opened in a different browser. Request a new link from this browser.',
  admin_required:
    'Access denied: Administrator privileges are required to open that page.',
  faculty_required:
    'Access denied: Instructor or administrator privileges are required to open that page.',
  auth_required: 'Please sign in to continue to that page.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  if (!params.error && isSupabaseConfigured()) {
    const session = await getSessionContext();
    if (session.user && session.role) {
      redirect(resolvePostLoginPath(params.next, session.role));
    }
  }
  const rawNext = params.next ?? '';
  const targetsAdmin =
    rawNext === '/admin' ||
    rawNext.startsWith('/admin/') ||
    /(?:^|\/)admin(?:\/|$)/i.test(rawNext);
  const targetsFaculty =
    rawNext === '/faculty' ||
    rawNext.startsWith('/faculty/') ||
    /(?:^|\/)faculty(?:\/|$)/i.test(rawNext);

  const nextPath =
    targetsAdmin || targetsFaculty
      ? '/classroom'
      : getSafeRedirectPath(params.next, '/classroom');

  const derivedError = targetsAdmin
    ? errorMessages.admin_required
    : targetsFaculty
      ? errorMessages.faculty_required
      : undefined;
  const initialError =
    (params.error ? errorMessages[params.error] : undefined) ?? derivedError;

  return (
    <section className="section section-compact auth-shell">
      <div className="auth-card">
        <p className="eyebrow">WELCOME BACK</p>
        <h1 className="page-title auth-title">Sign in to Curio</h1>
        <p className="lead auth-lead">
          Continue your enrolled courses and saved progress across devices.
        </p>
        <AuthForm
          key={initialError ?? 'login'}
          action={loginAction}
          submitLabel="Sign in"
          nextPath={nextPath}
          initialError={initialError}
          fields={[
            { name: 'email', label: 'Email address', type: 'email', autoComplete: 'email' },
            {
              name: 'password',
              label: 'Password',
              type: 'password',
              autoComplete: 'current-password',
              minLength: 8,
            },
          ]}
        />
        <div className="auth-links">
          <Link className="text-link" href="/forgot-password">
            Forgot password?
          </Link>
          <Link className="text-link" href="/signup">
            Create a student account
          </Link>
        </div>
      </div>
    </section>
  );
}
