import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { CheckCircle2, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setUser } = useAuth();
  const [status, setStatus] = useState('processing'); // 'processing' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function handleAuthCallback() {
      try {
        // 1. Check for URL error parameters from Supabase (e.g. expired link)
        const error = searchParams.get('error') || new URLSearchParams(window.location.hash.slice(1)).get('error');
        const errorDescription = searchParams.get('error_description') || new URLSearchParams(window.location.hash.slice(1)).get('error_description');

        if (error) {
          if (isMounted) {
            setStatus('error');
            setErrorMessage(errorDescription || 'Authentication link is invalid or has expired.');
          }
          return;
        }

        // 2. Check for PKCE auth code in search parameters or hash
        const code = searchParams.get('code') || new URLSearchParams(window.location.hash.slice(1)).get('code');
        if (code) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            if (isMounted) {
              setStatus('error');
              setErrorMessage(exchangeError.message || 'Failed to exchange verification code for session.');
            }
            return;
          }

          if (data?.user && isMounted) {
            setStatus('success');
            toast.success('Email confirmed successfully! Welcome to DeadlineAI.');
            setTimeout(() => {
              if (isMounted) navigate('/dashboard', { replace: true });
            }, 1000);
            return;
          }
        }

        // 3. Fallback: Check if session is already established (e.g., implicit grant hash)
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          if (isMounted) {
            setStatus('error');
            setErrorMessage(sessionError.message);
          }
          return;
        }

        if (session?.user && isMounted) {
          setStatus('success');
          toast.success('Email confirmed! Redirecting to your dashboard...');
          setTimeout(() => {
            if (isMounted) navigate('/dashboard', { replace: true });
          }, 1000);
        } else {
          // If no session found and no code, redirect to login
          if (isMounted) {
            setStatus('success');
            navigate('/login', { replace: true });
          }
        }
      } catch (err) {
        if (isMounted) {
          setStatus('error');
          setErrorMessage(err.message || 'An unexpected error occurred during email verification.');
        }
      }
    }

    handleAuthCallback();

    return () => {
      isMounted = false;
    };
  }, [navigate, searchParams, setUser]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {status === 'processing' && (
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Verifying your email...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Please wait while we confirm your credentials and set up your student workspace.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Email Verified Successfully!
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your account is active. Taking you to your dashboard...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Verification Link Issue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {errorMessage || 'This link may have already been used or has expired.'}
            </p>
            <button
              onClick={() => navigate('/login', { replace: true })}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition-colors"
            >
              <span>Go to Sign In</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
