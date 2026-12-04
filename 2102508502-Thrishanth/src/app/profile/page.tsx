"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type User = { name: string; email: string; role: "ADMIN" | "STUDENT" };

function readCachedUser(): User | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("ciap_user") ?? "null");
    if (typeof value === "object" && value !== null && "name" in value && "email" in value && "role" in value && typeof value.name === "string" && typeof value.email === "string" && (value.role === "ADMIN" || value.role === "STUDENT")) {
      return { name: value.name, email: value.email, role: value.role };
    }
  } catch { /* Ignore malformed local profile data. */ }
  return null;
}

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const cachedUser = readCachedUser();
    if (cachedUser) setUser(cachedUser);
    void fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result) => {
        if (!active || !result) return;
        const currentUser = result.data?.user as User | null | undefined;
        if (currentUser?.name && currentUser.email && (currentUser.role === "ADMIN" || currentUser.role === "STUDENT")) {
          setUser(currentUser);
          try { localStorage.setItem("ciap_user", JSON.stringify(currentUser)); } catch { /* The authenticated page does not depend on browser storage. */ }
        } else {
          try { localStorage.removeItem("ciap_user"); } catch { /* Continue to the sign-in page. */ }
          window.location.replace("/login");
        }
      })
      .catch(() => {
        if (active && !cachedUser) window.location.replace("/login");
      })
      .finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);

  return <main className="mx-auto min-h-[70vh] max-w-4xl px-5 py-12">
    <p className="text-sm font-medium text-emerald-800">Your account</p>
    <h1 className="mt-2 text-4xl font-semibold text-emerald-950">Profile</h1>
    {!checked || !user ? <p className="mt-6 text-slate-600" role="status">Loading your profile…</p> : <section className="mt-8 rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold">Personal details</h2>
      <dl className="mt-5 grid gap-5 sm:grid-cols-2">
        <div><dt className="text-sm text-slate-500">Name</dt><dd className="mt-1 font-medium">{user.name}</dd></div>
        <div><dt className="text-sm text-slate-500">Email</dt><dd className="mt-1 font-medium">{user.email}</dd></div>
        <div><dt className="text-sm text-slate-500">Account type</dt><dd className="mt-1 font-medium">{user.role === "ADMIN" ? "Administrator" : "Student"}</dd></div>
      </dl>
      <div className="mt-6 flex flex-wrap gap-4 border-t pt-4 text-sm">
        <Link href="/" className="font-medium text-emerald-800 underline">Back to home</Link>
        <Link href={user.role === "ADMIN" ? "/admin" : "/support"} className="font-medium text-emerald-800 underline">{user.role === "ADMIN" ? "Admin dashboard" : "Student support"}</Link>
      </div>
      <p className="mt-4 text-sm text-slate-600">You’ll stay signed in on this device until you log out.</p>
    </section>}
  </main>;
}
