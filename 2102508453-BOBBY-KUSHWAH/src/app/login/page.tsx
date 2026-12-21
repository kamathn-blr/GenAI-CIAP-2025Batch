"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { UserRole } from "@/types";
import {
  Building2,
  Lock,
  Mail,
  GraduationCap,
  Wrench,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  User,
  Loader2,
} from "lucide-react";

interface UsnLookupResult {
  allowed: boolean;
  usn?: string;
  fullName?: string;
  branch?: string;
  alreadyRegistered?: boolean;
  message?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { refreshSession } = useApp();

  const [selectedRole, setSelectedRole] = useState<UserRole>("student");
  const [usn, setUsn] = useState("");
  const [usnLookup, setUsnLookup] = useState<UsnLookupResult | null>(null);
  const [lookingUpUsn, setLookingUpUsn] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetUsn, setResetUsn] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetSuccessMsg, setResetSuccessMsg] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const handleRoleSelect = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMsg("");
    setPassword("");
    if (role === "student") {
      setEmail("");
    } else if (role === "staff") {
      setEmail("navaneeth.kamath@intellipaat.com");
    } else {
      setEmail("ujwalm.guttedar@intellipaat.com");
    }
  };

  // Automatic Student Name lookup once USN is entered
  useEffect(() => {
    if (selectedRole !== "student") return;
    const normalized = usn.trim().toUpperCase();
    if (normalized.length < 5) {
      setUsnLookup(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookingUpUsn(true);
      try {
        const res = await fetch(
          `/api/auth/usn?usn=${encodeURIComponent(normalized)}`,
          { signal: controller.signal }
        );
        const json = await res.json();
        setUsnLookup(json);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setUsnLookup(null);
        }
      } finally {
        setLookingUpUsn(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [usn, selectedRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      const payload =
        selectedRole === "student"
          ? { role: "student", usn: usn.trim().toUpperCase(), password }
          : { role: selectedRole, email: email.trim().toLowerCase(), password };

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        setErrorMsg(json.error || "Invalid credentials or unauthorized user.");
        setLoading(false);
        return;
      }

      await refreshSession();

      if (selectedRole === "admin") router.push("/admin");
      else if (selectedRole === "staff") router.push("/staff");
      else router.push("/student");
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to complete sign in.");
      setLoading(false);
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
          CampusFix Portal
        </h2>
        <p className="mt-1 text-center text-xs text-blue-200">
          Authorized Access Only • IST Maintenance Tracking System
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl border border-slate-100 sm:px-10">
          {/* Strict Role Selector */}
          <div className="mb-6">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Select Account Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleRoleSelect("student")}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  selectedRole === "student"
                    ? "border-blue-600 bg-blue-50/70 text-blue-700 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 text-slate-600"
                }`}
              >
                <GraduationCap className="w-4 h-4 mb-1 text-blue-600" />
                <span>Student</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleSelect("staff")}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  selectedRole === "staff"
                    ? "border-amber-600 bg-amber-50/70 text-amber-700 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 text-slate-600"
                }`}
              >
                <Wrench className="w-4 h-4 mb-1 text-amber-600" />
                <span>Staff</span>
              </button>

              <button
                type="button"
                onClick={() => handleRoleSelect("admin")}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                  selectedRole === "admin"
                    ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 shadow-sm"
                    : "border-slate-200 hover:border-slate-300 text-slate-600"
                }`}
              >
                <ShieldCheck className="w-4 h-4 mb-1 text-indigo-600" />
                <span>Admin</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {selectedRole === "student" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student USN
                  </label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="2102508..."
                      value={usn}
                      onChange={(e) => setUsn(e.target.value.toUpperCase())}
                      className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 uppercase"
                    />
                    {lookingUpUsn && (
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                </div>

                {/* Automatically filled Student Name from USN */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student Name (Auto-filled)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      readOnly
                      value={
                        usnLookup?.allowed
                          ? `${usnLookup.fullName} (${usnLookup.branch || "IST-2025"})`
                          : ""
                      }
                      placeholder="Enter your valid USN above to verify name..."
                      className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-xs font-semibold focus:outline-none ${
                        usnLookup?.allowed
                          ? "bg-emerald-50/70 border-emerald-300 text-emerald-900"
                          : "bg-slate-100 border-slate-200 text-slate-500"
                      }`}
                    />
                  </div>

                  {usnLookup && !usnLookup.allowed && (
                    <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                      {usnLookup.message || "USN not authorized."}
                    </p>
                  )}

                  {usnLookup?.allowed && !usnLookup.alreadyRegistered && (
                    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
                      <span className="font-semibold">
                        Verified: {usnLookup.fullName}.
                      </span>{" "}
                      Complete one-time registration before signing in:{" "}
                      <Link
                        href={`/register?usn=${encodeURIComponent(usnLookup.usn || usn)}`}
                        className="font-bold text-blue-700 underline"
                      >
                        Register now →
                      </Link>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {selectedRole === "admin"
                    ? "Authorized Admin Email"
                    : "Authorized Staff Email"}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder={
                      selectedRole === "admin"
                        ? "ujwalm.guttedar@intellipaat.com"
                        : "navaneeth.kamath@intellipaat.com"
                    }
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetUsn(usn);
                  setResetEmail(email);
                  setResetError("");
                  setResetSuccessMsg("");
                  setResetSent(false);
                  setShowResetModal(true);
                }}
                className="font-semibold text-blue-600 hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={
                loading ||
                (selectedRole === "student" &&
                  (!usnLookup?.allowed || !usnLookup?.alreadyRegistered))
              }
              className="w-full mt-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
            >
              <span>
                {loading
                  ? "Verifying..."
                  : `Sign In as ${selectedRole.toUpperCase()}`}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 bg-slate-50 p-3 rounded-xl text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700 block mb-0.5">
              Strict Allowlist Enforcement Active:
            </span>
            Only allowlisted IST-2025 student USNs and authorized Admin/Staff emails can access CampusFix and file complaints.
          </div>

          <p className="mt-4 text-center text-xs text-slate-600">
            First-time student?{" "}
            <Link
              href="/register"
              className="font-semibold text-blue-600 hover:underline"
            >
              Register with your USN
            </Link>
          </p>
        </div>
      </div>

      {/* Password Reset Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Reset / Update Password
              </h3>
              <button
                onClick={() => setShowResetModal(false)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {resetSent ? (
              <div className="text-center py-4 space-y-2 text-xs">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="font-bold text-slate-900">Update Password Link Sent</p>
                <p className="text-slate-600 leading-relaxed">{resetSuccessMsg}</p>
                <button
                  onClick={() => setShowResetModal(false)}
                  className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold"
                >
                  Close
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setResetSending(true);
                  setResetError("");
                  try {
                    const body =
                      selectedRole === "student"
                        ? { role: "student", usn: resetUsn.trim().toUpperCase() }
                        : { role: selectedRole, email: resetEmail.trim().toLowerCase() };

                    const res = await fetch("/api/auth/forgot-password", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(body),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      setResetError(json.error || "Unable to send password update email.");
                      setResetSending(false);
                      return;
                    }
                    setResetSuccessMsg(json.message || "Password reset email sent.");
                    setResetSent(true);
                  } catch (err: any) {
                    setResetError(err?.message || "Network error sending reset link.");
                  } finally {
                    setResetSending(false);
                  }
                }}
                className="space-y-3 text-xs"
              >
                {resetError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{resetError}</span>
                  </div>
                )}

                {selectedRole === "student" ? (
                  <>
                    <p className="text-slate-600">
                      Enter your registered <strong>IST-2025 USN</strong>. We will send an <strong>Update Password</strong> link to the email linked to your account.
                    </p>
                    <input
                      type="text"
                      required
                      value={resetUsn}
                      onChange={(e) => setResetUsn(e.target.value.toUpperCase())}
                      placeholder="2102508..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    {usnLookup?.allowed && resetUsn.trim().toUpperCase() === usnLookup.usn && (
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Account: {usnLookup.fullName}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-slate-600">
                      Enter your authorized email address to receive an <strong>Update Password</strong> link.
                    </p>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder={
                        selectedRole === "admin"
                          ? "ujwalm.guttedar@intellipaat.com"
                          : "navaneeth.kamath@intellipaat.com"
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </>
                )}

                <p className="text-[10px] text-slate-400">
                  For account security, current passwords are encrypted and cannot be viewed in plain text — use the email link to set a new password.
                </p>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetSending}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-semibold"
                  >
                    {resetSending ? "Sending..." : "Send Update Link"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
