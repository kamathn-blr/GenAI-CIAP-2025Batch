"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse, Loader2, LockKeyhole, Mail, UserRound } from "lucide-react";
import { requestJson } from "@/lib/client-api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await requestJson(mode === "signin" ? "/api/auth/login" : "/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, full_name: name }),
      });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const signup = mode === "signup";
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand-icon"><HeartPulse size={28} /></div>
        <span className="eyebrow"><span className="eyebrow-line" /> YOUR PERSONAL HEALTH SPACE</span>
        <h1>{signup ? "Create your account." : "Welcome back."}</h1>
        <p className="login-description">{signup ? "Your appointments, medicines and reports stay private to you." : "Sign in to your private HealthMate dashboard."}</p>
        <form onSubmit={submit} className="login-form">
          {signup && (
            <>
              <label htmlFor="hm-name">Full name</label>
              <div className="login-input-wrap"><UserRound size={17} /><input id="hm-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required /></div>
            </>
          )}
          <label htmlFor="hm-email">Email</label>
          <div className="login-input-wrap"><Mail size={17} /><input id="hm-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required /></div>
          <label htmlFor="hm-password">Password</label>
          <div className="login-input-wrap"><LockKeyhole size={17} /><input id="hm-password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={signup ? "At least 8 characters" : "Your password"} required /></div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" type="submit" disabled={loading || !email.trim() || !password}>
            {loading ? <><Loader2 size={17} className="spin" /> Please wait…</> : signup ? "Create account" : "Sign in securely"}
          </button>
        </form>
        <p className="login-footnote">
          {signup ? "Already have an account? " : "New here? "}
          <button type="button" className="hm-link" onClick={() => { setMode(signup ? "signin" : "signup"); setError(""); }}>
            {signup ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>
    </main>
  );
}
