import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ArrowLeft } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [serverMsg, setServerMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setServerMsg(data.message);
      toast(data.email_sent ? 'Reset link sent to your email.' : data.message, data.email_sent ? 'success' : 'info');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F7FC] dark:bg-[#15162B] px-4">
      <div className="w-full max-w-md card-surface p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Reset Password</h1>
            <p className="text-xs text-slate-500">Enter your account email to request a reset link</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
            className="input-field"
          />
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        {serverMsg && (
          <div className="rounded-xl bg-[#F7F7FC] dark:bg-[#15162B] border border-[#E5E6F3] dark:border-[#2D3158] p-3 text-xs text-slate-600 dark:text-slate-300">
            {serverMsg}
          </div>
        )}

        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6257E8] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
        </Link>
      </div>
    </div>
  );
}
