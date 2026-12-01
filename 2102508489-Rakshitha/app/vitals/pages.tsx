"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Activity, Plus } from "lucide-react";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { METRICS } from "@/lib/metrics";
import { Trends, type Measurement } from "@/components/Trends";

const QUICK = ["bp", "glucose_fasting", "glucose_pp", "weight_kg", "height_cm", "pulse", "hemoglobin", "platelets"];

export default function VitalsPage() {
  const [items, setItems] = useState<Measurement[]>([]);
  const [metric, setMetric] = useState("bp");
  const [value, setValue] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [date, setDate] = useState(getLocalDateString());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await requestJson<{ measurements: Measurement[] }>("/api/measurements");
      setItems(d.measurements);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load vitals");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const payload =
        metric === "bp"
          ? [{ metric_key: "bp_systolic", value: Number(value), measured_at: date }, { metric_key: "bp_diastolic", value: Number(diastolic), measured_at: date }]
          : [{ metric_key: metric, value: Number(value), measured_at: date }];
      await requestJson("/api/measurements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: payload }) });
      setMessage("Saved.");
      setValue(""); setDiastolic("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!confirm("Delete this reading?")) return;
    try { await requestJson(`/api/measurements?id=${id}`, { method: "DELETE" }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not delete"); }
  }

  const unit = metric === "bp" ? "mmHg" : METRICS[metric]?.unit;

  return (
    <main className="content">
      <section className="welcome"><div className="welcome-copy">
        <div className="eyebrow"><span className="eyebrow-line" />VITALS &amp; TRENDS</div>
        <h1>Track how you&apos;re <span>changing.</span></h1>
        <p>Log BP, sugar, weight and more. Values from your reports show up here too, with your previous reading next to the latest one.</p>
      </div></section>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-header"><div><span className="panel-kicker">NEW READING</span><h3>Add a vital</h3></div><Activity /></div>
        <form className="hm-form" onSubmit={submit}>
          <div className="hm-form-grid">
            <label>Measure
              <select value={metric} onChange={(e) => setMetric(e.target.value)}>
                {QUICK.map((k) => <option key={k} value={k}>{k === "bp" ? "Blood pressure" : METRICS[k].label}</option>)}
                <optgroup label="More">
                  {Object.keys(METRICS).filter((k) => !QUICK.includes(k) && !k.startsWith("bp_")).map((k) => <option key={k} value={k}>{METRICS[k].label}</option>)}
                </optgroup>
              </select>
            </label>
            <label>{metric === "bp" ? "Systolic (top)" : `Value${unit ? ` (${unit})` : ""}`}
              <input type="number" step="any" min="0" required value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
            {metric === "bp" && (
              <label>Diastolic (bottom)
                <input type="number" step="any" min="0" required value={diastolic} onChange={(e) => setDiastolic(e.target.value)} />
              </label>
            )}
            <label>Date
              <input type="date" required max={getLocalDateString()} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <button className="primary-button" disabled={busy}><Plus size={16} />{busy ? "Saving…" : "Save reading"}</button>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
      </section>

      <section className="panel">
        <div className="panel-header"><div><span className="panel-kicker">PREVIOUS VS NOW</span><h3>Your trends</h3></div></div>
        <Trends measurements={items} onDelete={remove} />
      </section>
      <p style={{ marginTop: 14 }}>These numbers are for tracking only and are not a diagnosis. Talk to your doctor about changes that worry you.</p>
    </main>
  );
}
