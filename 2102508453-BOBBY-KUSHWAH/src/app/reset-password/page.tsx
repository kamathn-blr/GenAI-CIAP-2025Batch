"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/context/AppContext";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  Building2,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Loader2,
  ShieldCheck,
} from "lucide-react";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useApp();

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [accountLabel, setAccountLabel] = useState("");
  const [accountRole, setAccountRole] = useState<string>("student");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    const hydrateUser = (user: any) => {
      if (!user) return;
      setHasRecoverySession(true);
      const name =
        user.user_metadata?.full_name || user.email || "Authorized User";
      const usn = user.user_metadata?.student_id;
      setAccountLabel(usn ? `${name} (USN: ${usn})` : name);
      setAccountRole(user.user_metadata?.role || "student");
      setErrorMsg("");
    };

    const initRecovery = async () => {
      try {
        // 1. Handle implicit hash tokens (#access_token=...&refresh_token=...&type=recovery)
        if (typeof window !== "undefined" && window.location.hash) {
          const hashParams = new URLSearchParams(
            window.location.hash.substring(1)
          );
          const hashErrDesc =
            hashParams.get("error_description") || hashParams.get("error");
          const accessToken = hashParams.get("access_token");
          const refreshToken = hashParams.get("refresh_token");

          if (hashErrDesc) {
            setErrorMsg(decodeURIComponent(hashErrDesc.replace(/\+/g, " ")));
            setCheckingSession(false);
            return;
          }

          if (accessToken && refreshToken) {
            const { data, error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            window.history.replaceState(null, "", "/reset-password");
            if (error) {
              setErrorMsg(error.message || "Could not verify reset link.");
              setCheckingSession(false);
              return;
            }
            if (data?.user) {
              hydrateUser(data.user);
              setCheckingSession(false);
              return;
            }
          }
        }

        // 2. Handle PKCE (?code=...) or OTP token_hash (?token_hash=...&type=recovery)
        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const type = searchParams.get("type") as EmailOtpType | null;
        const urlErr =
          searchParams.get("error_description") || searchParams.get("error");

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (!error && data?.user) {
            hydrateUser(data.user);
            setCheckingSession(false);
            return;
          }
          if (error) {
            setErrorMsg(error.message);
          }
        } else if (tokenHash && type) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (!error && data?.user) {
            hydrateUser(data.user);
            setCheckingSession(false);
            return;
          }
          if (error) {
            setErrorMsg(error.message);
          }
        } else if (urlErr) {
          setErrorMsg(
            "This password reset link is invalid or has expired. Request a new one from Sign In."
          );
        }

        // 3. Fallback: check if user session already exists (e.g. via /auth/callback)
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          hydrateUser(user);
        }
      } finally {
        setCheckingSession(false);
      }
    };

    initRecovery();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") &&
        session?.user
      ) {
        hydrateUser(session.user);
        setCheckingSession(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [searchParams]);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (newPassword.length < 6) {
      setErrorMsg("Password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match. Please re-enter both fields.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setErrorMsg(error.message || "Could not update password.");
        setSaving(false);
        return;
      }

      setUpdated(true);
      await refreshSession();

      const dest =
        accountRole === "admin"
          ? "/admin"
          : accountRole === "staff"
          ? "/staff"
          : "/student";

      setTimeout(() => {
        router.push(dest);
      }, 1400);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unexpected error updating password.");
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-slate-900 to-slate-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
              <Building2 className="w-7 h-7" />
            </div>
          </Link>
        </div>
        <h2 className="mt-4 text-center text-2xl font-black text-white tracking-tight">
          Update Password
        </h2>
        <p className="mt-1 text-center text-xs text-blue-200">
          Set a new password for your CampusFix account
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl border border-slate-100 sm:px-10">
          {checkingSession ? (
            <div className="py-8 text-center space-y-2 text-xs text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              <p>Verifying password reset link...</p>
            </div>
          ) : updated ? (
            <div className="text-center py-6 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Password Updated Successfully!
              </h3>
              <p className="text-xs text-slate-500">
                Redirecting you to your CampusFix Portal...
              </p>
            </div>
          ) : !hasRecoverySession ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Reset Link Expired or Missing
                </h3>
                <p className="text-xs text-slate-600">
                  {errorMsg ||
                    "Open the password update link sent to your email, or request a fresh reset link from the Sign In page."}
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm"
              >
                <span>Back to Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              {accountLabel && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Updating password for <strong>{accountLabel}</strong>
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
              >
                <span>{saving ? "Updating Password..." : "Update Password"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white text-xs">
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
