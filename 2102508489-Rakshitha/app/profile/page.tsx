"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, UserRound } from "lucide-react";
import { getLocalDateString, requestJson } from "@/lib/client-api";

type Form = {
  full_name: string; date_of_birth: string; gender: string; height_cm: string; weight_kg: string;
  blood_group: string; conditions: string; allergies: string; current_medications: string; phone: string; email_reminders: boolean;
};
const EMPTY: Form = { full_name: "", date_of_birth: "", gender: "", height_cm: "", weight_kg: "", blood_group: "", conditions: "", allergies: "", current_medications: "", phone: "", email_reminders: true };

export default function ProfilePage() {
  const router = useRouter();
  const [f, setF] = useState<Form>(EMPTY);
  const [email, setEmail] = useState("");
  const [firstTime, setFirstTime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    requestJson<{ profile: (Partial<Record<keyof Form, string | number | boolean | null>> & { profile_completed?: boolean }) | null; email: string | null }>("/api/profile")
      .then((d) => {
        setEmail(d.email ?? "");
        const p = d.profile;
        setFirstTime(!p?.profile_completed);
        if (p) setF({
          full_name: String(p.full_name ?? ""), date_of_birth: String(p.date_of_birth ?? ""), gender: String(p.gender ?? ""),
          height_cm: p.height_cm != null ? String(p.height_cm) : "", weight_kg: p.weight_kg != null ? String(p.weight_kg) : "",
          blood_group: String(p.blood_group ?? ""), conditions: String(p.conditions ?? ""), allergies: String(p.allergies ?? ""),
          current_medications: String(p.current_medications ?? ""), phone: String(p.phone ?? ""), email_reminders: p.email_reminders !== false,
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load profile"));
  }, []);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      await requestJson("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      setMessage("Profile saved.");
      if (firstTime) router.replace("/");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save"); }
    finally { setBusy(false); }
  }

  async function testEmail() {
    setBusy(true); setError(""); setMessage("");
    try {
      const d = await requestJson<{ sentTo: string }>("/api/reminders/send", { method: "POST" });
      setMessage(`Reminder email sent to ${d.sentTo}.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not send"); }
    finally { setBusy(false); }
  }

  return (
    <main className="content">
      <section className="welcome"><div className="welcome-copy">
        <div className="eyebrow"><span className="eyebrow-line" />{firstTime ? "WELCOME" : "YOUR PROFILE"}</div>
        <h1>{firstTime ? "Tell us about " : "Your "}<span>{firstTime ? "yourself." : "details."}</span></h1>
        <p>{firstTime ? "A few details so reminders and the AI assistant can be personal. You can change them any time." : "Keep your details up to date. Height and weight changes are tracked over time."}</p>
      </div></section>

      <form onSubmit={save} className="hm-form">
        <section className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-header"><div><span className="panel-kicker">ABOUT YOU</span><h3>Patient information</h3></div><UserRound /></div>
          <div className="hm-form-grid">
            <label>Full name *<input required value={f.full_name} onChange={set("full_name")} maxLength={120} /></label>
            <label>Date of birth<input type="date" max={getLocalDateString()} value={f.date_of_birth} onChange={set("date_of_birth")} /></label>
            <label>Gender
              <select value={f.gender} onChange={set("gender")}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select>
            </label>
            <label>Height (cm) *<input required type="number" step="any" min="30" max="260" value={f.height_cm} onChange={set("height_cm")} /></label>
            <label>Weight (kg) *<input required type="number" step="any" min="2" max="400" value={f.weight_kg} onChange={set("weight_kg")} /></label>
            <label>Blood group
              <select value={f.blood_group} onChange={set("blood_group")}><option value="">Unknown</option>{["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => <option key={b}>{b}</option>)}</select>
            </label>
            <label>Phone<input value={f.phone} onChange={set("phone")} maxLength={30} /></label>
          </div>
          <label className="hm-wide">Current medications
            <textarea rows={2} value={f.current_medications} onChange={set("current_medications")} placeholder="e.g. Metformin 500 mg twice a day" maxLength={500} />
          </label>
          <label className="hm-wide">Existing conditions
            <textarea rows={2} value={f.conditions} onChange={set("conditions")} placeholder="e.g. Type 2 diabetes, asthma" maxLength={500} />
          </label>
          <label className="hm-wide">Allergies
            <textarea rows={2} value={f.allergies} onChange={set("allergies")} maxLength={500} />
          </label>
        </section>

        <section className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-header"><div><span className="panel-kicker">EMAIL REMINDERS</span><h3>Get emails for what&apos;s coming up</h3></div><Mail /></div>
          <label className="hm-check">
            <input type="checkbox" checked={f.email_reminders} onChange={(e) => setF({ ...f, email_reminders: e.target.checked })} />
            Email me about upcoming appointments and today&apos;s medications{email ? ` at ${email}` : ""}
          </label>
          <p>You get a morning summary, plus an email when an appointment or medication is added, changed or cancelled.</p>
          <button type="button" className="secondary-button" disabled={busy} onClick={testEmail}><Mail size={15} />Send me a test reminder now</button>
        </section>

        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Saving…" : firstTime ? "Save and continue" : "Save profile"}</button>
      </form>
    </main>
  );
}
