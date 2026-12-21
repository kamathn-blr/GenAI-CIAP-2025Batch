import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../services/api';
import ServerWakeBanner from '../components/common/ServerWakeBanner';

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname + (location.state?.from?.search || '') || '/';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async (values) => {
    try {
      await login(values.email.trim(), values.password);
      toast('Welcome back to TeamMate AI!', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      toast(extractErrorMessage(err, 'Invalid credentials'), 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F7FC] dark:bg-[#15162B] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ai-gradient text-white shadow-glow">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Sign in to TeamMate AI
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Your Intelligent Workspace for Smarter Team Collaboration
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="card-surface p-7 space-y-5">
          <ServerWakeBanner />

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="email"
              placeholder="you@university.edu"
              className="input-field"
              {...register('email', {
                required: 'Email is required',
                setValueAs: (v) => (typeof v === 'string' ? v.trim() : v),
                pattern: { value: /^\S+@\S+\.\S+$/, message: 'Enter a valid email address' },
              })}
            />
            {errors.email && <p className="mt-1 text-xs text-[#EF4444]">{errors.email.message}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#6257E8] dark:text-[#A78BFA] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              className="input-field"
              {...register('password', { required: 'Password is required' })}
            />
            {errors.password && <p className="mt-1 text-xs text-[#EF4444]">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3">
            {isSubmitting ? 'Signing in...' : 'Sign In'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline">
              Create one
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
