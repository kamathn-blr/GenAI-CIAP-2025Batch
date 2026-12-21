"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, Upload, RefreshCw, Sparkles, Trash2, Check } from "lucide-react";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { Trends, type Measurement } from "@/components/Trends";

type Report = { id: string; original_name: string; mime_type: string; file_size: number; report_date: string | null; report_type: string | null; lab_name: string | null; created_at: string };
type Draft = { metric_key: string; metric_label: string; value: string; unit: string; reference_range: string | null; measured_at: string | null; corrected: boolean; keep: boolean };

export default function HealthRecordsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [reportType, setReportType] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ reportId: string; name: string; date: string; rows: Draft[] } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [r, m] = await Promise.all([
        requestJson<{ reports: Report[] }>("/api/health-reports"),
        requestJson<{ measurements: Measurement[] }>("/api/measurements"),
      ]);
      setReports(r.reports || []);
      setMeasurements(m.measurements || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load records"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function upload() {
    if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      if (reportType) form.set("report_type", reportType);
      if (reportDate) form.set("report_date", reportDate);
      const r = await fetch("/api/health-reports", { method: "POST", body: form });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Upload failed");
      setMessage("Report uploaded. Click “Read with AI” to pull out the values.");
      setFile(null); setReportType(""); setReportDate("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  }

  async function extract(r: Report) {
    setBusy(true); setError(""); setMessage(""); setReview(null);
    try {
      const d = await requestJson<{ extraction: { report_date: string | null; measurements: Array<{ metric_key: string; metric_label: string; value: number; unit: string; reference_range: string | null; measured_at: string | null }> } }>(
        "/api/health-reports/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report_id: r.id }) });
      const date = d.extraction.report_date || r.report_date || getLocalDateString();
      if (!d.extraction.measurements.length) { setMessage("The AI did not find any measurable values in this file."); return; }
      setReview({
        reportId: r.id, name: r.original_name, date,
        rows: d.extraction.measurements.map((m) => ({ ...m, value: String(m.value), measured_at: m.measured_at || date, corrected: false, keep: true })),
      });
    } catch (e) { setError(e instanceof Error ? e.message : "Extraction failed"); }
    finally { setBusy(false); }
  }

  function edit(i: number, patch: Partial<Draft>) {
    setReview((rv) => rv && { ...rv, rows: rv.rows.map((row, j) => (j === i ? { ...row, ...patch, corrected: patch.value !== undefined ? true : row.corrected } : row)) });
  }

  async function save() {
    if (!review) return;
    const rows = review.rows.filter((r) => r.keep);
    if (!rows.length) { setError("Tick at least one value to save."); return; }
    setBusy(true); setError("");
    try {
      await requestJson("/api/health-reports", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.reportId, report_date: review.date, measurements: rows.map((r) => ({ ...r, value: Number(r.value) })) }),
      });
      setMessage(`Saved ${rows.length} value${rows.length > 1 ? "s" : ""} to your health history.`);
      setReview(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }

  async function removeReport(r: Report) {
    if (!confirm(`Delete ${r.original_name} and the values taken from it?`)) return;
    try { await requestJson(`/api/health-reports?id=${r.id}`, { method: "DELETE" }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete"); }
  }

  async function removeMeasurement(id: string) {
    if (!confirm("Delete this reading?")) return;
    try { await requestJson(`/api/measurements?id=${id}`, { method: "DELETE" }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete"); }
  }

  return (
    <main className="content">
      <section className="welcome"><div className="welcome-copy">
        <div className="eyebrow"><span className="eyebrow-line" />HEALTH RECORDS</div>
        <h1>Your health, <span>in context.</span></h1>
        <p>Upload a blood report, lab PDF or a screenshot. HealthMate reads the values, you check them, and they are tracked over time.</p>
      </div></section>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-header"><div><span className="panel-kicker">REPORT LIBRARY</span><h3>Upload a report or screenshot</h3></div><FileText /></div>
        <p>PDF, PNG, JPG or WEBP · maximum 12 MB</p>
        <div className="hm-form">
          <div className="hm-form-grid">
            <label>Report type (optional)<input value={reportType} onChange={(e) => setReportType(e.target.value)} placeholder="e.g. CBC, Lipid profile" maxLength={60} /></label>
            <label>Report date (optional)<input type="date" max={getLocalDateString()} value={reportDate} onChange={(e) => setReportDate(e.target.value)} /></label>
            <label>File<input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="primary-button" disabled={!file || busy} onClick={upload}><Upload size={16} />{busy ? "Working…" : "Upload report"}</button>
            <button className="secondary-button" onClick={() => void load()}><RefreshCw size={16} />Refresh</button>
          </div>
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </section>

      {review && (
        <section className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-header"><div><span className="panel-kicker">CHECK BEFORE SAVING</span><h3>Values found in {review.name}</h3></div><Sparkles /></div>
          <p>AI can misread a report. Fix anything that looks wrong and untick values you don&apos;t want.</p>
          <label className="hm-inline">Report date <input type="date" value={review.date} onChange={(e) => setReview({ ...review, date: e.target.value, rows: review.rows.map((r) => ({ ...r, measured_at: e.target.value })) })} /></label>
          <div className="hm-table-wrap">
            <table className="hm-table">
              <thead><tr><th></th><th>Test</th><th>Value</th><th>Unit</th><th>Reference</th></tr></thead>
              <tbody>
                {review.rows.map((r, i) => (
                  <tr key={i}>
                    <td><input type="checkbox" checked={r.keep} onChange={(e) => edit(i, { keep: e.target.checked })} aria-label={`Keep ${r.metric_label}`} /></td>
                    <td>{r.metric_label}</td>
                    <td><input type="number" step="any" value={r.value} onChange={(e) => edit(i, { value: e.target.value })} style={{ width: 100 }} /></td>
                    <td>{r.unit}</td>
                    <td>{r.reference_range || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
            <button className="primary-button" disabled={busy} onClick={save}><Check size={16} />Save to my history</button>
            <button className="secondary-button" onClick={() => setReview(null)}>Discard</button>
          </div>
        </section>
      )}

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-header"><div><span className="panel-kicker">YOUR FILES</span><h3>Saved reports ({reports.length})</h3></div></div>
        {reports.length === 0 ? <p>No reports uploaded yet.</p> : (
          <div className="appointment-list">
            {reports.map((r) => (
              <article className="appointment-item" key={r.id}>
                <div className="pill-icon"><FileText size={18} /></div>
                <div className="appointment-info">
                  <strong>{r.original_name}</strong>
                  <span>{r.report_type || "Health report"}{r.lab_name ? ` · ${r.lab_name}` : ""}</span>
                  <small>{r.report_date || new Date(r.created_at).toLocaleDateString("en-IN")} · {(r.file_size / 1024).toFixed(0)} KB</small>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="secondary-button" disabled={busy} onClick={() => void extract(r)}><Sparkles size={15} />Read with AI</button>
                  <button className="hm-icon-btn" onClick={() => void removeReport(r)} aria-label="Delete report" title="Delete report"><Trash2 size={16} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header"><div><span className="panel-kicker">PREVIOUS VS NOW</span><h3>Your tracked values</h3></div></div>
        <Trends measurements={measurements} onDelete={removeMeasurement} />
      </section>
      <p style={{ marginTop: 14 }}>AI-extracted values must be reviewed before they are added to your history. This feature does not diagnose or replace medical advice.</p>
    </main>
  );
}
