import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../services/api';
import ServerWakeBanner from '../components/common/ServerWakeBanner';

export default function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  const passwordValue = watch('password');

  const onSubmit = async (values) => {
    try {
      await registerAccount({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        confirm_password: values.confirm_password,
      });
      toast('Account created! Welcome to TeamMate AI.', 'success');
      navigate('/');
    } catch (err) {
      toast(extractErrorMessage(err, 'Registration failed'), 'error');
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
            Create your workspace
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Collaborate with your team powered by Gemini AI
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="card-surface p-7 space-y-4">
          <ServerWakeBanner />

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              autoComplete="name"
              placeholder="Aarav Sharma"
              className="input-field"
              {...register('full_name', {
                required: 'Full name is required',
                minLength: { value: 2, message: 'At least 2 characters required' },
              })}
            />
            {errors.full_name && <p className="mt-1 text-xs text-[#EF4444]">{errors.full_name.message}</p>}
          </div>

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
              placeholder="aarav@university.edu"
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
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              className="input-field"
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 8, message: 'Password must be at least 8 characters' },
              })}
            />
            {errors.password && <p className="mt-1 text-xs text-[#EF4444]">{errors.password.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Confirm Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              className="input-field"
              {...register('confirm_password', {
                required: 'Please confirm your password',
                validate: (val) => val === passwordValue || 'Passwords do not match',
              })}
            />
            {errors.confirm_password && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.confirm_password.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3 mt-2">
            <UserPlus className="h-4 w-4" />
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#6257E8] dark:text-[#A78BFA] hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
