"use client";

import React from "react";
import { useApp } from "@/context/AppContext";
import { ShieldCheck, Wrench, GraduationCap } from "lucide-react";

/**
 * Displays the authenticated user's verified identity and USN/role cleanly
 * (no role-switching or demo bypass controls).
 */
export function RoleSwitcherBar() {
  const { currentUser, isSupabaseAuthenticated } = useApp();

  if (!isSupabaseAuthenticated || !currentUser.id) {
    return null;
  }

  const RoleIcon =
    currentUser.role === "admin"
      ? ShieldCheck
      : currentUser.role === "staff"
      ? Wrench
      : GraduationCap;

  return (
    <div className="bg-slate-900 text-white text-xs px-4 py-2 border-b border-slate-800">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 relative">
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <RoleIcon className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-slate-300">
            Signed in as <strong className="text-white">{currentUser.name}</strong>
            {currentUser.studentId ? (
              <span className="ml-1.5 font-mono text-blue-300">
                (USN: {currentUser.studentId} • {currentUser.department})
              </span>
            ) : (
              <span className="ml-1.5 text-slate-400">
                ({currentUser.role.toUpperCase()} • {currentUser.department})
              </span>
            )}
          </span>
        </div>

        <span className="text-[11px] text-emerald-400 font-medium hidden sm:inline">
          Verified Access Session
        </span>
      </div>
    </div>
  );
}
