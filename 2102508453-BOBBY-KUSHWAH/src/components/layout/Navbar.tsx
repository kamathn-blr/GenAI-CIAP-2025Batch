"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { formatDate } from "@/lib/utils";
import {
  Menu,
  Bell,
  ChevronDown,
  CheckCheck,
  LogOut,
} from "lucide-react";
import Link from "next/link";

interface NavbarProps {
  onToggleSidebar: () => void;
}

export function Navbar({ onToggleSidebar }: NavbarProps) {
  const router = useRouter();
  const {
    currentUser,
    currentRole,
    isSupabaseAuthenticated,
    signOut,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const handleSignOut = async () => {
    setShowRoleDropdown(false);
    await signOut();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between">
      {/* Left side: Mobile menu toggle + breadcrumb */}
      <div className="flex items-center gap-4">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          aria-label="Toggle navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="hidden sm:flex items-center text-sm font-medium text-slate-700">
          <span className="text-slate-400">Portal /</span>
          <span className="ml-1 capitalize text-blue-700 font-semibold">
            {currentRole} Center
          </span>
          {isSupabaseAuthenticated && (
            <span className="ml-2 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
              Live Auth
            </span>
          )}
        </div>
      </div>

      {/* Right side: Notifications, Role selector, User profile */}
      <div className="flex items-center gap-3">
        {/* Quick Submit button for students */}
        {currentRole === "student" && (
          <Link
            href="/student/new"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
          >
            <span>+ Submit Complaint</span>
          </Link>
        )}

        {/* Live Notification Bell */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowRoleDropdown(false);
            }}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg relative transition-colors"
            title="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 text-xs">
              <div className="px-4 py-2 border-b border-slate-100 font-semibold text-slate-900 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span>Notifications</span>
                  {unreadNotificationsCount > 0 && (
                    <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-semibold">
                      {unreadNotificationsCount} Unread
                    </span>
                  )}
                </div>
                {unreadNotificationsCount > 0 && (
                  <button
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-800"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length > 0 ? (
                  notifications.map((n) => (
                    <Link
                      key={n.id}
                      href={`/student/complaints/${n.complaintId}`}
                      onClick={() => {
                        markNotificationRead(n.id);
                        setShowNotifications(false);
                      }}
                      className={`block p-3 hover:bg-slate-50 transition-colors ${
                        !n.isRead ? "bg-blue-50/40" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-slate-800">{n.title}</p>
                        {!n.isRead && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-slate-600 mt-0.5 line-clamp-2">
                        {n.message}
                      </p>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        {formatDate(n.createdAt)}
                      </span>
                    </Link>
                  ))
                ) : (
                  <div className="p-6 text-center text-slate-400">
                    No notifications yet for {currentRole}.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Pill / Role Indicator */}
        <div className="relative">
          <button
            onClick={() => {
              setShowRoleDropdown(!showRoleDropdown);
              setShowNotifications(false);
            }}
            className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-slate-100/80 transition-all text-xs"
          >
            <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
              {(currentUser.name || "U")[0]}
            </div>
            <div className="text-left">
              <p className="font-semibold text-slate-900 leading-tight max-w-[140px] sm:max-w-[200px] truncate">
                {currentUser.name || "Campus User"}
              </p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">
                {currentUser.studentId ? `USN ${currentUser.studentId}` : currentUser.role}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5 shrink-0" />
          </button>

          {showRoleDropdown && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs">
              <div className="px-3 py-2 border-b border-slate-100 space-y-0.5">
                <p className="font-semibold text-slate-800">{currentUser.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                {currentUser.studentId && (
                  <p className="text-[11px] font-mono text-blue-700 font-semibold">
                    USN: {currentUser.studentId} ({currentUser.department})
                  </p>
                )}
              </div>

              <div className="p-1">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-rose-600 hover:bg-rose-50 font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
