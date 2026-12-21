"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  Wrench,
  Users,
  BarChart3,
  CheckCircle2,
  Settings,
  HelpCircle,
  ExternalLink,
  ShieldCheck,
  Building2,
  LogOut,
  X,
  KeyRound,
} from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentRole, currentUser, signOut } = useApp();

  const studentLinks = [
    { href: "/student", label: "Dashboard", icon: LayoutDashboard },
    { href: "/student/new", label: "Submit Complaint", icon: PlusCircle },
    { href: "/student/complaints", label: "My Complaints", icon: FileText },
  ];

  const staffLinks = [
    { href: "/staff", label: "Staff Dashboard", icon: LayoutDashboard },
    { href: "/staff/assigned", label: "Assigned Complaints", icon: Wrench },
  ];

  const adminLinks = [
    { href: "/admin", label: "Admin Dashboard", icon: LayoutDashboard },
    { href: "/admin/complaints", label: "Manage Complaints", icon: FileText },
    { href: "/admin/users", label: "Manage Users", icon: Users },
    { href: "/admin/reports", label: "Reports & Analytics", icon: BarChart3 },
    { href: "/admin/developers", label: "API & Webhooks", icon: KeyRound },
  ];

  const activeLinks =
    currentRole === "student"
      ? studentLinks
      : currentRole === "staff"
      ? staffLinks
      : adminLinks;

  const roleLabel = {
    student: "Student Portal",
    staff: "Staff Service Portal",
    admin: "Administrative Console",
  }[currentRole];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-slate-300 border-r border-slate-800 flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-md shadow-blue-500/20">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-white text-base tracking-tight block leading-tight">
                CampusFix
              </span>
              <span className="text-[10px] text-blue-400 font-medium uppercase tracking-wider block">
                {roleLabel}
              </span>
            </div>
          </Link>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current User Quick Snippet */}
        <div className="p-4 mx-3 my-3 bg-slate-800/60 rounded-xl border border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-sm shrink-0">
              {(currentUser.name || "U")
                .split(" ")
                .filter(Boolean)
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.name || "Campus User"}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {currentUser.studentId
                  ? `${currentUser.studentId} • ${currentUser.department}`
                  : currentUser.department}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Section */}
        <div className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Main Navigation
          </p>

          {activeLinks.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== "/student" &&
                item.href !== "/staff" &&
                item.href !== "/admin" &&
                pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-5 mt-4 border-t border-slate-800/80">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Account
            </p>
            <Link
              href="/"
              className="flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <ExternalLink className="w-4 h-4 text-slate-500" />
                Landing Page
              </span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                onClose();
                await signOut();
                router.push("/login");
              }}
              className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-slate-800/80 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <LogOut className="w-4 h-4" />
                Sign Out
              </span>
            </button>
          </div>
        </div>

        {/* Footer info */}
        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
          <span>v1.0 • College Project</span>
          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Online
          </span>
        </div>
      </aside>
    </>
  );
}

