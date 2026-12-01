import Link from 'next/link';
import { forgotPasswordAction } from '@/app/auth/actions';
import { AuthForm } from '@/components/auth-form';

const errorMessages: Record<string, string> = {
  session_required:
    'Open the reset link from your email or sign in first before setting a new password.',
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const initialError = params.error ? errorMessages[params.error] : undefined;

  return (
    <section className="section section-compact auth-shell">
      <div className="auth-card">
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h1 className="page-title auth-title">Reset your password</h1>
        <p className="lead auth-lead">
          Enter your email address and we will send a password recovery link if an account exists.
        </p>
        <AuthForm
          key={initialError ?? 'forgot'}
          action={forgotPasswordAction}
          submitLabel="Send reset link"
          initialError={initialError}
          fields={[{ name: 'email', label: 'Email address', type: 'email', autoComplete: 'email' }]}
        />
        <div className="auth-links">
          <Link className="text-link" href="/login">
            Back to sign in
          </Link>
        </div>
      </div>
    </section>
  );
}
