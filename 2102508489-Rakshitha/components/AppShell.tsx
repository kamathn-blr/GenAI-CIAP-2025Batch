"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/login";

  useEffect(() => {
    if (isLogin) {
      setCheckingSession(false);
      return;
    }
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { authenticated?: boolean; profileComplete?: boolean }) => {
        if (!active) return;
        if (!data.authenticated) router.replace("/login");
        else if (!data.profileComplete && pathname !== "/profile") router.replace("/profile");
        else setCheckingSession(false);
      })
      .catch(() => {
        if (active) router.replace("/login");
      });
    return () => { active = false; };
  }, [isLogin, pathname, router]);

  if (isLogin) return <>{children}</>;
  if (checkingSession) {
    return <div className="hm-session-loading"><HeartPulse size={30} className="loading-pulse" /><span>Opening your health space…</span></div>;
  }

  return (
    <>
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <section className="main-area">
        <Topbar onMenuOpen={() => setMobileOpen(true)} />
        {children}
      </section>
    </>
  );
}
