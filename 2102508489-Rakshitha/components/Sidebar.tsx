"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  HeartPulse,
  LayoutDashboard,
  CalendarDays,
  Pill,
  FileText,
  Bell,
  Sparkles,
  Settings,
  Activity,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";

const NAV = [
  { name: "Overview", href: "/", icon: LayoutDashboard },
  { name: "Appointments", href: "/appointments", icon: CalendarDays },
  { name: "Medications", href: "/medications", icon: Pill },
  { name: "Health Records", href: "/health-records", icon: FileText },
  { name: "Vitals & Trends", href: "/vitals", icon: Activity },
  { name: "Reminders", href: "/reminders", icon: Bell },
  { name: "AI Assistant", href: "/assistant", icon: Sparkles },
  { name: "My Profile", href: "/profile", icon: UserRound },
  { name: "Settings", href: "/settings", icon: Settings },
];

type Props = {
  mobileOpen: boolean;
  onClose: () => void;
};

export function Sidebar({ mobileOpen, onClose }: Props) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          className="mobile-overlay"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <HeartPulse size={25} strokeWidth={2} />
          </div>
          <div className="brand-text">
            <h2>
              healthmate<span>.</span>
            </h2>
            <p>YOUR PERSONAL HEALTH SPACE</p>
          </div>
          <button
            className="mobile-close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        <p className="side-label">WORKSPACE</p>

        <nav className="nav-list">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`nav-link ${active ? "active" : ""}`}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.name}</span>
                {active && <span className="nav-dot" />}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-promo">
            <div className="promo-icon">
              <Sparkles size={19} />
            </div>
            <p>Little steps. Better health.</p>
            <span>Make time for yourself. Your wellbeing deserves attention.</span>
            <div className="promo-decoration" />
          </div>

          <div className="profile">
            <div className="avatar">
              <UserRound size={19} />
            </div>
            <div>
              <strong>My Health Space</strong>
              <span>Personal dashboard</span>
            </div>
            <ShieldCheck size={17} className="profile-shield" />
          </div>
        </div>
      </aside>
    </>
  );
}
