import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LogOut, Users } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function normalizeTokenInput(raw) {
  const trimmed = raw.trim();
  if (trimmed.includes('token=')) {
    try {
      const url = new URL(trimmed);
      return url.searchParams.get('token') || trimmed;
    } catch {
      const match = trimmed.match(/token=([^&\s]+)/);
      if (match) return match[1];
    }
  }
  return trimmed;
}

export default function JoinTeamPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const paramToken = searchParams.get('token');
    if (paramToken) setToken(paramToken);
  }, [searchParams]);

  const handleJoin = async (e) => {
    e.preventDefault();
    const cleanToken = normalizeTokenInput(token);
    if (!cleanToken) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await api.post('/teams/join', { token: cleanToken });
      toast(`Joined team "${data.name}"!`, 'success');
      navigate('/teams');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Could not join team');
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto mt-10">
      <div className="card-surface p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl ai-gradient text-white">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Join a Team</h1>
            <p className="text-xs text-slate-500">
              Signed in as <strong className="text-slate-700 dark:text-slate-200">{user?.email}</strong>
            </p>
          </div>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Invitation Token or Link
            </label>
            <input
              type="text"
              required
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Paste invitation token or invite link..."
              className="input-field font-mono text-xs"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-3 text-xs text-[#EF4444] space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {errorMsg.toLowerCase().includes('different email') && (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold underline hover:opacity-80"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out and log in with the invited email
                </button>
              )}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            <CheckCircle2 className="h-4 w-4" />
            {loading ? 'Joining...' : 'Accept & Join Team'}
          </button>
        </form>
      </div>
    </div>
  );
}
