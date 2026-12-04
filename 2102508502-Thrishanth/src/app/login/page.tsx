"use client";

import { useState } from "react";

export default function LoginPage() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setMessage("");
    setBusy(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Unable to sign in. Check your details and try again.");
        setBusy(false);
        return;
      }
      try { localStorage.setItem("ciap_user", JSON.stringify({ name: result.data.user.name, email: result.data.user.email, role: result.data.user.role })); } catch { /* The session cookie still works when storage is disabled. */ }
      window.location.replace("/");
    } catch {
      setMessage("We could not reach the sign-in service. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-xl border border-emerald-950/10 bg-white p-8 shadow-sm">
        <a href="/" className="text-sm text-emerald-800">← Northstar University</a>
        <h1 className="mt-5 text-3xl font-semibold text-emerald-950">Sign in</h1>
        <p className="mt-2 text-slate-600">Manage your support requests with your university account.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium" htmlFor="email">Email</label>
            <input required type="email" name="email" id="email" autoComplete="email" inputMode="email" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="password">Password</label>
            <div className="mt-1 flex rounded-lg border border-slate-300 focus-within:ring-2 focus-within:ring-emerald-700">
              <input required type={showPassword ? "text" : "password"} name="password" id="password" autoComplete="current-password" className="min-w-0 flex-1 rounded-l-lg px-3 py-2.5 outline-none" />
              <button type="button" className="rounded-r-lg px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>
            </div>
          </div>
          <button disabled={busy} className="w-full rounded-lg bg-emerald-900 py-3 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {message && <p role="alert" aria-live="assertive" className="text-sm text-red-700">{message}</p>}
        </form>

        <div className="mt-6 rounded-lg bg-emerald-50 p-4 text-sm">
          <p className="font-medium text-emerald-950">New to Northstar?</p>
          <a href="/signup" className="mt-1 inline-block font-semibold text-emerald-800 underline">Create a student account</a>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500">Staff and administrators should sign in with their assigned account. Admin access is granted by an administrator.</p>
      </section>
    </main>
  );
}
