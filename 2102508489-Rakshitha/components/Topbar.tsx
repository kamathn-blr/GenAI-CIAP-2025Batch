"use client";

import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Moon, Sun, UserRound } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import Link from "next/link";

type Props = {
  onMenuOpen: () => void;
  pendingReminders?: number;
};

const LABELS: Record<string, string> = {
  "/": "Overview",
  "/appointments": "Appointments",
  "/medications": "Medications",
  "/reminders": "Reminders",
  "/assistant": "AI Assistant",
  "/settings": "Settings",
};

export function Topbar({ onMenuOpen, pendingReminders = 0 }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggleTheme } = useTheme();

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }
  const pageLabel = LABELS[pathname] ?? "Overview";

  return (
    <header className="topbar">
      <div className="top-left">
        <button
          className="mobile-menu"
          onClick={onMenuOpen}
          aria-label="Open menu"
        >
          <Menu size={21} />
        </button>
        <div className="breadcrumb">
          HEALTHMATE <span>/</span> {pageLabel.toUpperCase()}
        </div>
      </div>

      <div className="top-actions">
        <button
          id="theme-toggle"
          className="icon-button theme-button"
          onClick={toggleTheme}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          title={dark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        <Link
          href="/reminders"
          className="icon-button notification-button"
          aria-label={`View reminders${pendingReminders > 0 ? ` (${pendingReminders} pending)` : ""}`}
        >
          <Bell size={19} />
          {pendingReminders > 0 && <span className="notification-dot" />}
        </Link>

        <button className="icon-button" onClick={signOut} aria-label="Sign out" title="Sign out">
          <LogOut size={18} />
        </button>
        <div className="top-avatar">
          <UserRound size={19} />
        </div>
      </div>
    </header>
  );
}
