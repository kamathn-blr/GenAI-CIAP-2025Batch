"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/context/AppContext";
import {
  Building2,
  Lock,
  Mail,
  User,
  GraduationCap,
  Phone,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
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

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession } = useApp();

  const initialUsn = (searchParams.get("usn") || "").trim().toUpperCase();
  const [usn, setUsn] = useState(initialUsn);
  const [usnLookup, setUsnLookup] = useState<UsnLookupResult | null>(null);
  const [lookingUpUsn, setLookingUpUsn] = useState(false);

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successName, setSuccessName] = useState("");

  useEffect(() => {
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
  }, [usn]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!usnLookup?.allowed) {
      setErrorMsg("Enter a valid USN from the approved IST-2025 roster.");
      return;
    }

    if (usnLookup.alreadyRegistered) {
      setErrorMsg("This USN is already registered. Please sign in instead.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usn: usn.trim().toUpperCase(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        setErrorMsg(json.error || "Could not complete registration.");
        setLoading(false);
        return;
      }

      setSuccessName(json.user?.name || usnLookup.fullName || "Student");
      await refreshSession();

      setTimeout(() => {
        router.push("/student");
      }, 900);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unexpected error during registration.");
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
          Student Registration
        </h2>
        <p className="mt-1 text-center text-xs text-blue-200">
          Enter your authorized IST-2025 USN to auto-fill your name and create your password
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl border border-slate-100 sm:px-10">
          {successName ? (
            <div className="text-center py-6 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Welcome, {successName}!
              </h3>
              <p className="text-xs text-slate-500">
                Registration successful. Redirecting to your Student Portal...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    USN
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
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      placeholder="+91 98765..."
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name (Auto-filled from USN)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    readOnly
                    required
                    value={usnLookup?.allowed ? usnLookup.fullName || "" : ""}
                    placeholder="Auto-fills once valid USN is entered"
                    className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-xs font-semibold focus:outline-none ${
                      usnLookup?.allowed
                        ? "bg-emerald-50/70 border-emerald-300 text-emerald-900"
                        : "bg-slate-100 border-slate-200 text-slate-500"
                    }`}
                  />
                </div>
                {usnLookup && !usnLookup.allowed && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">
                    {usnLookup.message}
                  </p>
                )}
                {usnLookup?.allowed && usnLookup.alreadyRegistered && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">
                    This USN is already registered.{" "}
                    <Link href="/login" className="text-blue-700 underline font-bold">
                      Sign in here →
                    </Link>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Branch
                </label>
                <div className="relative">
                  <BookOpen className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <select
                    value={usnLookup?.branch || "IST-2025"}
                    disabled
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
                  >
                    <option value="IST-2025">IST-2025</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address (for Login &amp; Notifications)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="your.email@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Create Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={
                    loading || !usnLookup?.allowed || Boolean(usnLookup?.alreadyRegistered)
                  }
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
                >
                  <span>{loading ? "Creating Account..." : "Complete Registration"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}

          <p className="mt-4 text-center text-xs text-slate-600">
            Already registered?{" "}
            <Link
              href="/login"
              className="font-semibold text-blue-600 hover:underline"
            >
              Sign In with USN
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white text-xs">
          Loading registration form...
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
