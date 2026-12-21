"use client";

import { useState } from "react";

export default function SignupPage() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    const confirmPassword = String(fields.get("confirmPassword") ?? "");
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: fields.get("name"), email: fields.get("email"), password, confirmPassword }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "We could not create your account. Check your details and try again.");
        setBusy(false);
        return;
      }
      try { localStorage.setItem("ciap_user", JSON.stringify({ name: result.data.user.name, email: result.data.user.email, role: result.data.user.role })); } catch { /* The session cookie still works when storage is disabled. */ }
      window.location.replace("/");
    } catch {
      setMessage("We could not reach the sign-up service. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-xl border border-emerald-950/10 bg-white p-8 shadow-sm">
        <a href="/" className="text-sm text-emerald-800">← Northstar University</a>
        <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-emerald-700">Students and applicants</p>
        <h1 className="mt-2 text-3xl font-semibold text-emerald-950">Create your account</h1>
        <p className="mt-2 text-slate-600">Submit and follow up on support requests in one place.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium" htmlFor="name">Full name</label>
            <input required minLength={2} maxLength={100} name="name" id="name" autoComplete="name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="email">Email</label>
            <input required type="email" maxLength={254} name="email" id="email" autoComplete="email" inputMode="email" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="password">Password</label>
            <div className="mt-1 flex rounded-lg border border-slate-300 focus-within:ring-2 focus-within:ring-emerald-700">
              <input required type={showPassword ? "text" : "password"} minLength={12} maxLength={72} name="password" id="password" autoComplete="new-password" aria-describedby="password-help" className="min-w-0 flex-1 rounded-l-lg px-3 py-2.5 outline-none" />
              <button type="button" className="rounded-r-lg px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50" aria-label={showPassword ? "Hide passwords" : "Show passwords"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>
            </div>
            <p id="password-help" className="mt-1 text-xs text-slate-500">Use at least 12 characters.</p>
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="confirmPassword">Confirm password</label>
            <input required type={showPassword ? "text" : "password"} minLength={12} maxLength={72} name="confirmPassword" id="confirmPassword" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </div>
          <button disabled={busy} className="w-full rounded-lg bg-emerald-900 py-3 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">
            {busy ? "Creating account…" : "Create student account"}
          </button>
          {message && <p role="alert" aria-live="assertive" className="text-sm text-red-700">{message}</p>}
        </form>

        <p className="mt-6 text-sm text-slate-600">Already have an account? <a href="/login" className="font-semibold text-emerald-800 underline">Sign in</a></p>
        <p className="mt-4 text-xs leading-5 text-slate-500">Staff and administrator accounts are created by a portal administrator.</p>
      </section>
    </main>
  );
}
