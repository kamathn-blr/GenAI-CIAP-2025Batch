import { redirect } from 'next/navigation';
import { resetPasswordAction } from '@/app/auth/actions';
import { AuthForm } from '@/components/auth-form';
import { getSessionContext } from '@/lib/auth';

export default async function ResetPasswordPage() {
  const session = await getSessionContext();
  if (!session.user) {
    redirect('/forgot-password?error=session_required');
  }

  return (
    <section className="section section-compact auth-shell">
      <div className="auth-card">
        <p className="eyebrow">SET NEW PASSWORD</p>
        <h1 className="page-title auth-title">Choose a new password</h1>
        <p className="lead auth-lead">
          Enter a new password of at least 8 characters for your account.
        </p>
        <AuthForm
          action={resetPasswordAction}
          submitLabel="Update password"
          fields={[
            {
              name: 'password',
              label: 'New password',
              type: 'password',
              autoComplete: 'new-password',
              minLength: 8,
            },
          ]}
        />
      </div>
    </section>
  );
}
