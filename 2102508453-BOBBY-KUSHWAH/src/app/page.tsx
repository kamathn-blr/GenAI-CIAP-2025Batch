"use client";

import React from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import {
  Building2,
  ShieldCheck,
  Wrench,
  GraduationCap,
  Sparkles,
  ArrowRight,
  Clock,
  Cpu,
  Lock,
} from "lucide-react";

export default function LandingPage() {
  const { isSupabaseAuthenticated, currentUser } = useApp();

  const portalHref =
    currentUser.role === "admin"
      ? "/admin"
      : currentUser.role === "staff"
      ? "/staff"
      : "/student";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-lg font-bold text-slate-900 tracking-tight leading-tight block">
                CampusFix
              </span>
              <span className="text-[10px] text-blue-600 font-semibold uppercase tracking-wider block">
                College Maintenance System
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isSupabaseAuthenticated && currentUser.id ? (
              <Link
                href={portalHref}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-all inline-flex items-center gap-1.5"
              >
                <span>Open Portal ({currentUser.name})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm shadow-blue-500/20 transition-all"
                >
                  Student Registration
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-14 pb-16 lg:pt-20 lg:pb-24 bg-gradient-to-b from-blue-50/60 via-slate-50 to-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/80 text-blue-800 text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Powered by Google Gemini AI Triage</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
              Smarter Campus Maintenance &amp; Real-Time Tracking
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
              Authorized IST-2025 students, maintenance staff, and administrators can report campus infrastructure issues, attach photos, and track repairs with AI-assisted prioritization.
            </p>

            {/* Authenticated Gateway Actions */}
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-600/20 transition-all hover:-translate-y-0.5"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Sign In with USN / Staff / Admin</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold rounded-xl shadow-sm transition-all hover:-translate-y-0.5"
              >
                <Lock className="w-4 h-4 text-blue-600" />
                <span>First-Time Student Registration (USN)</span>
              </Link>
            </div>
          </div>

          {/* Access Policy Notice */}
          <div className="mt-12 max-w-2xl mx-auto bg-white rounded-2xl shadow-xl shadow-blue-900/5 border border-slate-200/80 p-6">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>Verified Campus Access Required</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Access to complaint submission, live tracking timelines, technician assignment, and administrative controls is strictly restricted to verified <strong>IST-2025 USN</strong> student accounts and authorized campus personnel.
            </p>
            <div className="mt-4 grid sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
                <GraduationCap className="w-4 h-4 text-blue-600 mb-1" />
                <p className="font-bold text-slate-900">Students (IST-2025)</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Verify USN, auto-fill name, register &amp; track tickets</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
                <Wrench className="w-4 h-4 text-amber-600 mb-1" />
                <p className="font-bold text-slate-900">Maintenance Staff</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Manage assigned campus repair tasks</p>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100">
                <ShieldCheck className="w-4 h-4 text-indigo-600 mb-1" />
                <p className="font-bold text-slate-900">Administrator</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Dispatch technicians &amp; view analytics</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Pillar Cards */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Engineered for Campus Operations
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Connecting students, maintenance staff, and administration with verified authentication.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-5">
              <Cpu className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Gemini AI Triage Engine
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Analyzes student reports in real-time, categorizes fault types, scores emergency priority, and suggests actionable repair workflows.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-5">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Live Progression Timelines
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Complete transparency from complaint filing to technician assignment and resolution sign-off.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-5">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Strict Allowlist &amp; RLS Security
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Row Level Security policies, USN allowlist verification, API key authentication, and HMAC-signed webhooks.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-slate-900 text-slate-400 text-xs py-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-bold">
            <Building2 className="w-4 h-4 text-blue-400" />
            <span>CampusFix System</span>
          </div>
          <p>© 2026 CampusFix College Maintenance Complaint &amp; Tracking System.</p>
          <div className="flex gap-4">
            <Link href="/login" className="hover:text-white transition-colors">Sign In</Link>
            <Link href="/register" className="hover:text-white transition-colors">Student Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
