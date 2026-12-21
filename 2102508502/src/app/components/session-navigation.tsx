"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type SessionUser = { name: string; role: "ADMIN" | "STUDENT" };

function readCachedUser(): SessionUser | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("ciap_user") ?? "null");
    if (typeof value === "object" && value !== null && "name" in value && "role" in value && typeof value.name === "string" && (value.role === "ADMIN" || value.role === "STUDENT")) {
      return { name: value.name, role: value.role };
    }
  } catch { /* Ignore malformed local profile data. */ }
  return null;
}

export function SessionNavigation() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const cachedUser = readCachedUser();
    if (cachedUser) setUser(cachedUser);
    void fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result) => {
        if (!active || !result) return;
        const currentUser = result.data?.user as SessionUser | null | undefined;
        if (currentUser?.name && (currentUser.role === "ADMIN" || currentUser.role === "STUDENT")) {
          setUser(currentUser);
          localStorage.setItem("ciap_user", JSON.stringify(currentUser));
        } else {
          setUser(null);
          localStorage.removeItem("ciap_user");
        }
      })
      .catch(() => {
        // The API response is authoritative when available; cached display data
        // keeps the navigation useful while a deployment is rolling out.
      })
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => { active = false; };
  }, []);

  async function logOut() {
    try { localStorage.removeItem("ciap_user"); } catch { /* The session cookie is still cleared on the server. */ }
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { Accept: "application/json" } });
    } finally {
      window.location.replace("/");
    }
  }

  return <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
    <Link href="/info">Indian universities</Link>
    <Link href="/chat">Ask a question</Link>
    {!checked && !user ? <span className="text-slate-500" aria-live="polite">Checking account…</span> : user ? <>
      <span className="text-slate-600">Welcome, {user.name}</span>
      <Link href="/profile" className="font-medium text-emerald-900 underline">Profile</Link>
      <Link href={user.role === "ADMIN" ? "/admin" : "/support"}>{user.role === "ADMIN" ? "Admin dashboard" : "Student support"}</Link>
      <button type="button" onClick={() => void logOut()} className="font-medium text-emerald-800 underline">Log out</button>
    </> : <>
      <Link href="/login">Sign in</Link>
      <Link href="/signup">Create account</Link>
    </>}
  </nav>;
}
