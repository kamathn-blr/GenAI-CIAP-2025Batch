"use client";

import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { UserRole } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  Search,
  Shield,
  GraduationCap,
  Wrench,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  Loader2,
} from "lucide-react";

export default function ManageUsersPage() {
  const { users, toggleUserStatus } = useApp();
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [generatedModal, setGeneratedModal] = useState<{
    name: string;
    email: string;
    usn?: string | null;
    resetLink: string;
  } | null>(null);
  const [resetLinkError, setResetLinkError] = useState("");
  const [copied, setCopied] = useState(false);

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.studentId && u.studentId.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (u.employeeId && u.employeeId.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesRole = roleFilter === "all" || u.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const handleGenerateResetLink = async (userId: string) => {
    setGeneratingId(userId);
    setResetLinkError("");
    setCopied(false);
    try {
      const res = await fetch("/api/admin/reset-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setResetLinkError(json.error || "Failed to generate reset link.");
        return;
      }
      setGeneratedModal({
        name: json.user?.name || "User",
        email: json.user?.email || "",
        usn: json.user?.usn,
        resetLink: json.resetLink,
      });
    } catch (err: any) {
      setResetLinkError(err?.message || "Network error generating reset link.");
    } finally {
      setGeneratingId(null);
    }
  };

  const getRoleIcon = (role: UserRole) => {
    switch (role) {
      case "admin":
        return <Shield className="w-3.5 h-3.5 text-indigo-600" />;
      case "staff":
        return <Wrench className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <GraduationCap className="w-3.5 h-3.5 text-blue-600" />;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Registered Campus Directory
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified allowlisted IST-2025 student accounts, maintenance staff, and administrator
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Strict USN &amp; Role Allowlist Enforced</span>
          </div>
        </div>

        {resetLinkError && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
            {resetLinkError}
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, email, branch, or USN..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs w-full sm:w-auto overflow-x-auto">
            <button
              onClick={() => setRoleFilter("all")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                roleFilter === "all"
                  ? "bg-white text-slate-900 font-bold shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All Users ({users.length})
            </button>
            <button
              onClick={() => setRoleFilter("student")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                roleFilter === "student"
                  ? "bg-white text-blue-700 font-bold shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Students
            </button>
            <button
              onClick={() => setRoleFilter("staff")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                roleFilter === "staff"
                  ? "bg-white text-amber-700 font-bold shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Staff
            </button>
            <button
              onClick={() => setRoleFilter("admin")}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                roleFilter === "admin"
                  ? "bg-white text-indigo-700 font-bold shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Admins
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Branch / Department</th>
                  <th className="py-3 px-4">USN / Staff ID</th>
                  <th className="py-3 px-4">Contact Phone</th>
                  <th className="py-3 px-4">Joined Date</th>
                  <th className="py-3 px-4 text-right">Status &amp; Password Reset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                          {(u.name || "U")[0]}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">{u.name}</p>
                          <p className="text-[11px] text-slate-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize bg-slate-100 border border-slate-200 text-slate-700">
                        {getRoleIcon(u.role)}
                        <span>{u.role}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{u.department}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 font-semibold">
                      {u.studentId || u.employeeId || "—"}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{u.phone || "—"}</td>
                    <td className="py-3 px-4 text-slate-400">
                      {u.createdAt ? formatDate(u.createdAt).split(",")[0] : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => handleGenerateResetLink(u.id)}
                          disabled={generatingId === u.id}
                          title="Generate a one-time Password Reset Link (bypasses email rate limits)"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-semibold transition-colors disabled:opacity-50"
                        >
                          {generatingId === u.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <KeyRound className="w-3 h-3" />
                          )}
                          <span>Reset Link</span>
                        </button>

                        <button
                          onClick={() => toggleUserStatus(u.id)}
                          disabled={u.role === "admin"}
                          title={
                            u.role === "admin"
                              ? "Primary administrator cannot be suspended"
                              : "Click to toggle user active status"
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                            u.isActive !== false
                              ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                              : "text-slate-600 bg-slate-100 hover:bg-slate-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.isActive !== false ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {u.isActive !== false ? "Active" : "Suspended"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Generated Reset Link Modal */}
      {generatedModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                One-Time Password Update Link
              </h3>
              <button
                onClick={() => setGeneratedModal(null)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p>
                Generated for <strong className="text-slate-900">{generatedModal.name}</strong>
                {generatedModal.usn ? ` (USN: ${generatedModal.usn})` : ""}
              </p>
              <p className="text-[11px] text-slate-400">{generatedModal.email}</p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-mono text-slate-700 break-all max-h-28 overflow-y-auto">
              {generatedModal.resetLink}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGeneratedModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(generatedModal.resetLink);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied Link!" : "Copy Reset Link"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
