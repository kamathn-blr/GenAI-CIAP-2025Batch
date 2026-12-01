"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive, Check, ChevronDown, Edit2, Loader2, Pill, Plus, RotateCcw, X,
} from "lucide-react";
import type { Medication, MedicationLog } from "@/lib/db";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { ErrorNotice } from "@/components/ErrorNotice";

const FREQ_LABELS: Record<string, string> = {
  once_daily: "Once daily",
  twice_daily: "Twice daily",
  thrice_daily: "Three times daily",
  weekly: "Weekly",
  as_needed: "As needed",
};

const FREQ_DEFAULTS: Record<string, string[]> = {
  once_daily: ["08:00"],
  twice_daily: ["08:00", "20:00"],
  thrice_daily: ["08:00", "14:00", "20:00"],
  weekly: ["08:00"],
  as_needed: ["08:00"],
};

type FormData = {
  name: string;
  dosage: string;
  frequency: string;
  times: string[];
  start_date: string;
  end_date: string;
  notes: string;
  active: boolean;
};

const EMPTY: FormData = {
  name: "", dosage: "", frequency: "once_daily",
  times: ["08:00"], start_date: "",
  end_date: "", notes: "", active: true,
};

export default function MedicationsPage() {
  const [medications, setMedications] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<Medication | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDose, setPendingDose] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("active");
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    if (!today) return;
    setLoading(true);
    setError("");
    try {
      const [medData, logData] = await Promise.all([
        requestJson<{ medications?: Medication[] }>("/api/internal/medications"),
        requestJson<{ logs?: MedicationLog[] }>(`/api/internal/logs?date=${today}`),
      ]);
      setMedications(medData.medications ?? []);
      setLogs(logData.logs ?? []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    const timer = window.setTimeout(() => setToday(getLocalDateString()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!today) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load, today]);

  function handleFreqChange(freq: string) {
    setForm((p) => ({ ...p, frequency: freq, times: FREQ_DEFAULTS[freq] ?? ["08:00"] }));
  }

  function openAdd() {
    setForm({ ...EMPTY, start_date: today || getLocalDateString() });
    setEditing(null);
    setFormError("");
    setModal("add");
  }

  function openEdit(med: Medication) {
    setEditing(med);
    setFormError("");
    setForm({
      name: med.name, dosage: med.dosage, frequency: med.frequency,
      times: med.times, start_date: med.start_date,
      end_date: med.end_date ?? "", notes: med.notes ?? "", active: med.active,
    });
    setModal("edit");
  }

  function closeModal() { setModal(null); setEditing(null); setForm(EMPTY); setFormError(""); }

  async function save() {
    if (!form.name.trim() || !form.dosage.trim()) {
      setFormError("Medication name and dosage are required.");
      return;
    }
    setFormError("");
    setSaving(true);
    setError("");
    const payload = {
      name: form.name.trim(), dosage: form.dosage.trim(),
      frequency: form.frequency, times: form.times,
      start_date: form.start_date, end_date: form.end_date || null,
      notes: form.notes.trim() || null, active: form.active,
    };
    try {
      if (modal === "add") {
        await requestJson("/api/internal/medications/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else if (editing) {
        await requestJson("/api/internal/medications/mutate", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editing.id, ...payload }),
        });
      }
      closeModal();
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleMedicationActive(med: Medication) {
    if (med.active && !confirm("Deactivate this medication? Its dose history will be preserved.")) return;
    setError("");
    setDeletingId(med.id);
    try {
      await requestJson("/api/internal/medications/mutate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: med.id, active: !med.active }),
      });
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setDeletingId(null);
    }
  }

  async function toggleTaken(med: Medication, doseTime: string) {
    const existing = logs.find((l) => l.medication_id === med.id && l.dose_time === doseTime && l.log_date === today);
    const taken = !existing?.taken_at;
    const doseKey = `${med.id}:${doseTime}`;
    setError("");
    setPendingDose(doseKey);
    try {
      await requestJson("/api/internal/logs/upsert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medication_id: med.id, dose_time: doseTime, log_date: today, taken }),
      });
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setPendingDose(null);
    }
  }

  const filtered = medications.filter((m) => {
    if (filter === "active") return m.active;
    if (filter === "inactive") return !m.active;
    return true;
  });

  return (
    <div className="content">
      {error && !modal && <ErrorNotice message={error} onRetry={() => void load()} />}
      <section className="page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />DAILY ROUTINE</div>
          <h1>Medications</h1>
          <p>Manage your medication schedules and track daily doses.</p>
        </div>
        <div className="page-header-actions">
          <div className="filter-dropdown">
            <button className="filter-button" onClick={() => setFilterOpen((p) => !p)} aria-expanded={filterOpen}>
              {filter.charAt(0).toUpperCase() + filter.slice(1)} <ChevronDown size={15} />
            </button>
            {filterOpen && (
              <div className="dropdown-menu">
                {(["all", "active", "inactive"] as const).map((f) => (
                  <button key={f} className={filter === f ? "active" : ""} onClick={() => { setFilter(f); setFilterOpen(false); }}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button id="add-medication-btn" className="primary-button" onClick={openAdd}>
            <Plus size={18} /> Add medication
          </button>
        </div>
      </section>

      <div className="mini-stats">
        <div className="mini-stat"><span className="mini-stat-dot badge-upcoming" /><span>{medications.filter((m) => m.active).length}</span><span className="mini-stat-label">Active</span></div>
        <div className="mini-stat"><span className="mini-stat-dot badge-cancelled" /><span>{medications.filter((m) => !m.active).length}</span><span className="mini-stat-label">Inactive</span></div>
        <div className="mini-stat"><span className="mini-stat-dot badge-completed" /><span>{logs.filter((l) => l.taken_at && l.log_date === today).length}</span><span className="mini-stat-label">Taken today</span></div>
      </div>

      {loading ? (
        <div className="loading-state"><Pill size={28} className="loading-pulse" /><p>Loading medications…</p></div>
      ) : error ? (
        <div className="empty-page">
          <Pill size={42} />
          <h3>Medications are unavailable</h3>
          <p>Reconnect to your health data to view or manage your medication schedule.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-page">
          <Pill size={48} />
          <h3>No medications {filter !== "all" ? `(${filter})` : "added"} yet.</h3>
          <p>Add your first medication to start tracking.</p>
          <button className="primary-button" onClick={openAdd}><Plus size={17} /> Add medication</button>
        </div>
      ) : (
        <div className="med-cards">
          {filtered.map((med) => {
            const totalDoses = med.times.length;
            const takenDoses = med.times.filter((t) =>
              logs.some((l) => l.medication_id === med.id && l.dose_time === t && l.taken_at && l.log_date === today)
            ).length;
            const pct = totalDoses ? (takenDoses / totalDoses) * 100 : 0;

            return (
              <div key={med.id} className={`med-card ${!med.active ? "med-inactive" : ""}`}>
                <div className="med-card-header">
                  <div className="med-pill-icon"><Pill size={20} /></div>
                  <div className="med-card-info">
                    <strong>{med.name}</strong>
                    <span>{med.dosage} · {FREQ_LABELS[med.frequency]}</span>
                  </div>
                  <div className="med-card-actions">
                    <button className="icon-button" onClick={() => openEdit(med)} title="Edit"><Edit2 size={15} /></button>
                    <button className={`icon-button ${med.active ? "danger-button" : ""}`} onClick={() => toggleMedicationActive(med)} title={med.active ? "Deactivate medication" : "Reactivate medication"} aria-label={`${med.active ? "Deactivate" : "Reactivate"} ${med.name}`} disabled={deletingId === med.id}>{med.active ? <Archive size={15} /> : <RotateCcw size={15} />}</button>
                  </div>
                </div>

                <div className="med-card-meta">
                  <span>Start: {med.start_date}</span>
                  {med.end_date && <span>End: {med.end_date}</span>}
                  {!med.active && <span className="badge badge-cancelled">Inactive</span>}
                </div>

                {med.active && (
                  <>
                    <div className="med-progress-row">
                      <span>Today: {takenDoses}/{totalDoses} doses</span>
                      <span>{Math.round(pct)}%</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="dose-times">
                      {med.times.map((t) => {
                        const taken = logs.some((l) => l.medication_id === med.id && l.dose_time === t && l.taken_at && l.log_date === today);
                        return (
                          <button
                            key={t}
                            className={`dose-chip ${taken ? "dose-taken" : ""}`}
                            onClick={() => toggleTaken(med, t)}
                            title={taken ? "Mark as not taken" : "Mark as taken"}
                            aria-pressed={taken}
                            disabled={pendingDose === `${med.id}:${t}`}
                          >
                            {pendingDose === `${med.id}:${t}` ? (
                              <><Loader2 size={12} className="spin" /> Saving…</>
                            ) : (
                              <>{taken && <Check size={12} />} {t}</>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {med.notes && <p className="appt-notes">{med.notes}</p>}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {modal && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="med-modal-title">
            <div className="modal-header">
              <div>
                <span className="panel-kicker">DAILY ROUTINE</span>
                <h3 id="med-modal-title">{modal === "add" ? "Add medication" : "Edit medication"}</h3>
              </div>
              <button className="icon-button" onClick={closeModal} aria-label="Close"><X size={19} /></button>
            </div>
            {error && <ErrorNotice message={error} />}
            {formError && <ErrorNotice message={formError} title="Check the required fields" />}

            <label>Medication name *<input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Vitamin D3" /></label>
            <label>Dosage *<input value={form.dosage} onChange={(e) => setForm((p) => ({ ...p, dosage: e.target.value }))} placeholder="e.g. 1000 IU" /></label>

            <label>Frequency
              <select value={form.frequency} onChange={(e) => handleFreqChange(e.target.value)}>
                {Object.entries(FREQ_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>

            <div className="form-row">
              <label>Start date<input type="date" value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} /></label>
              <label>End date (optional)<input type="date" value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} /></label>
            </div>

            <label>Notes<textarea value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional notes…" rows={2} /></label>

            {modal === "edit" && (
              <label className="checkbox-label">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))} />
                Active
              </label>
            )}

            <button className="primary-button modal-submit" onClick={save} disabled={saving}>
              {saving ? "Saving…" : modal === "add" ? "Add medication" : "Update medication"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
