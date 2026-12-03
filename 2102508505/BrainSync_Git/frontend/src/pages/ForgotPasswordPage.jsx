import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../services/api';
import {
  Brain,
  Mail,
  Lock,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  // Steps: 'email' -> 'otp' -> 'reset' -> 'success'
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authApi.forgotPassword({ email: cleanEmail });
      setEmail(cleanEmail);
      setInfoMessage(
        res.message || 'If an account with that email exists, a recovery verification code has been sent.'
      );
      setCooldown(res.cooldownSeconds || 60);
      setOtp('');
      setStep('otp');
    } catch (err) {
      setError(err.message || 'Unable to send verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || resending) return;
    setError('');
    setInfoMessage('');

    try {
      setResending(true);
      const res = await authApi.forgotPassword({ email: email.trim().toLowerCase() });
      setInfoMessage(res.message || 'A new verification code has been sent to your email.');
      setCooldown(res.cooldownSeconds || 60);
      setOtp('');
      toast.success('Verification code resent.');
    } catch (err) {
      setError(err.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');

    const cleanOtp = otp.trim();
    if (!/^\d{6,8}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authApi.verifyResetOtp({
        email: email.trim().toLowerCase(),
        otp: cleanOtp,
      });

      if (res.success && res.resetToken) {
        setResetToken(res.resetToken);
        setInfoMessage('');
        setStep('reset');
        toast.success('Email verified. Please create a new password.');
      } else {
        setError(res.error || 'Verification failed.');
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');

    if (!resetToken) {
      setError('Email verification is required before resetting your password.');
      setStep('email');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await authApi.resetPassword({
        resetToken,
        newPassword,
        confirmPassword,
      });

      if (res.success) {
        setResetToken('');
        setNewPassword('');
        setConfirmPassword('');
        setOtp('');
        setStep('success');
        toast.success('Password updated successfully!');
      } else {
        setError(res.error || 'Unable to reset password.');
      }
    } catch (err) {
      setError(err.message || 'Unable to reset password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepIndex = step === 'email' ? 1 : step === 'otp' ? 2 : step === 'reset' ? 3 : 4;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-black">
      <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl p-8 shadow-2xl">
        {/* Progress indicator */}
        {step !== 'success' && (
          <div className="flex items-center justify-center gap-2 mb-6" aria-label="Password recovery progress">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-8 bg-lime-400'
                    : idx < stepIndex
                      ? 'w-5 bg-lime-400/60'
                      : 'w-5 bg-zinc-800'
                }`}
              />
            ))}
          </div>
        )}

        {/* STEP 1: REQUEST RECOVERY OTP */}
        {step === 'email' && (
          <>
            <div className="text-center mb-8">
              <div className="w-12 h-12 rounded-2xl bg-lime-400 text-black flex items-center justify-center mx-auto mb-4 shadow-md shadow-lime-400/20 font-black">
                <Brain className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h2 className="text-2xl font-black text-white">Forgot Password</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Enter your registered email to receive a recovery code
              </p>
            </div>

            {error && (
              <div className="mb-6 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Registered Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your registered email"
                    className="w-full pl-10 pr-4 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 mt-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? 'Sending Verification Code...' : 'Send Recovery Code'}
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </button>
            </form>
          </>
        )}

        {/* STEP 2: EMAIL OTP VERIFICATION */}
        {step === 'otp' && (
          <>
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-lime-400 text-black flex items-center justify-center mx-auto mb-4 shadow-md shadow-lime-400/20 font-black">
                <ShieldCheck className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h2 className="text-2xl font-black text-white">Verify Email Code</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Enter the verification code sent to <span className="text-zinc-200 font-semibold">{email}</span>
              </p>
            </div>

            {infoMessage && (
              <div className="mb-4 p-3 rounded-xl bg-lime-400/10 border border-lime-400/20 text-lime-300 text-xs font-medium">
                {infoMessage}
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label htmlFor="recovery-otp" className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Verification Code
                </label>
                <input
                  id="recovery-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={8}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full text-center tracking-[0.35em] text-lg font-mono font-black px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-lime-400 placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-xs placeholder:text-zinc-500 focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length < 6}
                className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? 'Verifying Code...' : 'Verify & Continue'}
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMessage('');
                  setOtp('');
                  setStep('email');
                }}
                className="text-zinc-400 hover:text-white font-semibold flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Change email
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={cooldown > 0 || resending}
                className="text-lime-400 hover:underline font-bold flex items-center gap-1.5 disabled:text-zinc-500 disabled:no-underline disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend OTP'}
              </button>
            </div>
          </>
        )}

        {/* STEP 3: RESET PASSWORD */}
        {step === 'reset' && (
          <>
            <div className="text-center mb-8">
              <div className="w-12 h-12 rounded-2xl bg-lime-400 text-black flex items-center justify-center mx-auto mb-4 shadow-md shadow-lime-400/20 font-black">
                <KeyRound className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h2 className="text-2xl font-black text-white">Reset Password</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Create a new password for <span className="text-zinc-200 font-semibold">{email}</span>
              </p>
            </div>

            {error && (
              <div className="mb-6 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-xs font-bold text-zinc-300 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-10 pr-10 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-2.5 text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">Must be at least 6 characters.</p>
              </div>

              <div>
                <label htmlFor="confirm-new-password" className="block text-xs font-bold text-zinc-300 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                  <input
                    id="confirm-new-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-10 pr-10 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-2.5 text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 mt-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? 'Updating Password...' : 'Update Password'}
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </button>
            </form>
          </>
        )}

        {/* STEP 4: SUCCESS */}
        {step === 'success' && (
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-2xl bg-lime-400/15 border border-lime-400/30 text-lime-400 flex items-center justify-center mx-auto mb-5">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-black text-white">Password Reset Successful</h2>
            <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
              Your password has been updated. You can now sign in with your new password.
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-3 mt-6 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2"
            >
              Return to Sign In
              <ArrowRight className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        )}

        {step !== 'success' && (
          <div className="mt-6 pt-6 border-t border-zinc-800/80 text-center text-xs text-zinc-400">
            Remembered your password?{' '}
            <Link to="/login" className="font-bold text-lime-400 hover:underline">
              Back to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
