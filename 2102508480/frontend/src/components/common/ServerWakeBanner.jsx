import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw, Wifi } from 'lucide-react';
import { wakeServer } from '../../services/api';

/**
 * Pings the backend /health endpoint on auth pages so free-tier cold starts
 * begin before form submission, and surfaces a retryable error if unreachable.
 */
export default function ServerWakeBanner() {
  const [status, setStatus] = useState('checking'); // checking | slow | ready | error

  const checkServer = useCallback(() => {
    let active = true;
    setStatus('checking');
    const slowTimer = setTimeout(() => {
      if (active) setStatus((prev) => (prev === 'checking' ? 'slow' : prev));
    }, 2500);

    wakeServer().then((ok) => {
      if (!active) return;
      clearTimeout(slowTimer);
      setStatus(ok ? 'ready' : 'error');
    });

    return () => {
      active = false;
      clearTimeout(slowTimer);
    };
  }, []);

  useEffect(() => checkServer(), [checkServer]);

  if (status === 'slow') {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
        <Wifi className="h-4 w-4 shrink-0 animate-pulse" />
        <span>Waking up cloud server (free tier takes ~30–45s on first visit)...</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Cloud server is unavailable or still restarting. Please retry in a moment.</span>
        </div>
        <button
          type="button"
          onClick={checkServer}
          className="inline-flex items-center gap-1 rounded-lg bg-rose-100 dark:bg-rose-500/20 px-2 py-1 font-semibold hover:bg-rose-200 dark:hover:bg-rose-500/30 transition"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
      </div>
    );
  }

  return null;
}
