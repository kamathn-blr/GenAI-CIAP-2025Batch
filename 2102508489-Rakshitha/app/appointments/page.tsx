"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays, CalendarX, Check, ChevronDown, Clock, Edit2, Plus, X,
} from "lucide-react";
import type { Appointment } from "@/lib/db";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { ErrorNotice } from "@/components/ErrorNotice";

type FormData = {
  doctor: string;
  specialty: string;
  date: string;
  time: string;
  notes: string;
  status: "upcoming" | "completed" | "cancelled";
};

const EMPTY: FormData = { doctor: "", specialty: "", date: "", time: "", notes: "", status: "upcoming" };

const STATUS_COLORS: Record<string, string> = {
  upcoming: "badge-upcoming",
  completed: "badge-completed",
  cancelled: "badge-cancelled",
};

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [filter, setFilter] = useState<"all" | "upcoming" | "completed" | "cancelled">("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await requestJson<{ appointments?: Appointment[] }>("/api/internal/appointments");
      setAppointments(data.appointments ?? []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setToday(getLocalDateString());
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function openAdd() {
    setForm(EMPTY);
    setEditing(null);
    setFormError("");
    setModal("add");
  }

  function openEdit(appt: Appointment) {
    setEditing(appt);
    setFormError("");
    setForm({
      doctor: appt.doctor,
      specialty: appt.specialty,
      date: appt.date,
      time: appt.time,
      notes: appt.notes ?? "",
      status: appt.status,
    });
    setModal("edit");
  }

  function closeModal() {
    setModal(null);
    setEditing(null);
    setForm(EMPTY);
    setFormError("");
  }

  async function save() {
    if (!form.doctor.trim() || !form.date || !form.time) {
      setFormError("Doctor name, date and time are required.");
      return;
    }
    setFormError("");
    setSaving(true);
    setError("");
    try {
      if (modal === "add") {
        await requestJson("/api/internal/appointments/mutate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            doctor: form.doctor.trim(),
            specialty: form.specialty.trim() || "General Consultation",
            date: form.date,
            time: form.time,
            notes: form.notes.trim() || null,
            status: form.status,
          }),
        });
      } else if (editing) {
        await requestJson("/api/internal/appointments/mutate", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editing.id, ...form, notes: form.notes || null }),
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

  async function cancelAppointment(id: string) {
    if (!confirm("Cancel this appointment? It will remain in your history.")) return;
    setDeleting(id);
    setError("");
    try {
      await requestJson("/api/internal/appointments/mutate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "cancelled" }),
      });
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setDeleting(null);
    }
  }

  const filtered = appointments.filter((a) => filter === "all" || a.status === filter);
  const sorted = [...filtered].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.time.localeCompare(b.time);
  });

  return (
    <div className="content">
      {error && !modal && <ErrorNotice message={error} onRetry={() => void load()} />}
      {/* Header */}
      <section className="page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />YOUR CALENDAR</div>
          <h1>Appointments</h1>
          <p>Manage and track all your doctor visits in one place.</p>
        </div>
        <div className="page-header-actions">
          <div className="filter-dropdown">
            <button className="filter-button" onClick={() => setFilterOpen((p) => !p)} aria-expanded={filterOpen}>
              {filter.charAt(0).toUpperCase() + filter.slice(1)} <ChevronDown size={15} />
            </button>
            {filterOpen && (
              <div className="dropdown-menu">
                {(["all", "upcoming", "completed", "cancelled"] as const).map((f) => (
                  <button key={f} className={filter === f ? "active" : ""} onClick={() => { setFilter(f); setFilterOpen(false); }}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button id="add-appointment-btn" className="primary-button" onClick={openAdd}>
            <Plus size={18} /> New appointment
          </button>
        </div>
      </section>

      {/* Stats row */}
      <div className="mini-stats">
        {(["upcoming", "completed", "cancelled"] as const).map((s) => (
          <div key={s} className="mini-stat">
            <span className={`mini-stat-dot ${STATUS_COLORS[s]}`} />
            <span>{appointments.filter((a) => a.status === s).length}</span>
            <span className="mini-stat-label">{s.charAt(0).toUpperCase() + s.slice(1)}</span>
          </div>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="loading-state"><CalendarDays size={28} className="loading-pulse" /><p>Loading appointments…</p></div>
      ) : error ? (
        <div className="empty-page">
          <CalendarDays size={42} />
          <h3>Appointments are unavailable</h3>
          <p>Reconnect to your health data to view or manage your visits.</p>
        </div>
      ) : sorted.length === 0 ? (
        <div className="empty-page">
          <CalendarDays size={48} />
          <h3>No appointments {filter !== "all" ? `(${filter})` : "yet"}.</h3>
          <p>Schedule your first doctor visit to get started.</p>
          <button className="primary-button" onClick={openAdd}><Plus size={17} /> Add appointment</button>
        </div>
      ) : (
        <div className="appt-cards">
          {sorted.map((appt) => {
            const dateObj = new Date(appt.date + "T12:00:00");
            const isToday = appt.date === today;
            return (
              <div key={appt.id} className={`appt-card ${isToday ? "appt-today" : ""}`}>
                <div className="appt-card-date">
                  <span>{dateObj.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</span>
                  <strong>{dateObj.getDate()}</strong>
                  <small>{dateObj.getFullYear()}</small>
                </div>
                <div className="appt-card-body">
                  <div className="appt-card-top">
                    <strong>{appt.doctor}</strong>
                    <span className={`badge ${STATUS_COLORS[appt.status]}`}>
                      {appt.status === "completed" ? <Check size={11} /> : null}
                      {appt.status.charAt(0).toUpperCase() + appt.status.slice(1)}
                    </span>
                  </div>
                  <span className="appt-specialty">{appt.specialty}</span>
                  <div className="appt-card-meta">
                    <span><Clock size={13} /> {appt.time}</span>
                    {isToday && <span className="today-pill">Today</span>}
                  </div>
                  {appt.notes && <p className="appt-notes">{appt.notes}</p>}
                </div>
                <div className="appt-card-actions">
                  <button className="icon-button" onClick={() => openEdit(appt)} title="Edit"><Edit2 size={16} /></button>
                  {appt.status === "upcoming" && (
                    <button
                      className="icon-button danger-button"
                      onClick={() => cancelAppointment(appt.id)}
                      title="Cancel appointment"
                      aria-label={`Cancel appointment with ${appt.doctor}`}
                      disabled={deleting === appt.id}
                    >
                      <CalendarX size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {modal && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="appt-modal-title">
            <div className="modal-header">
              <div>
                <span className="panel-kicker">YOUR CALENDAR</span>
                <h3 id="appt-modal-title">{modal === "add" ? "New appointment" : "Edit appointment"}</h3>
                <p>{modal === "add" ? "Add details for your upcoming doctor visit." : "Update appointment details."}</p>
              </div>
              <button className="icon-button" onClick={closeModal} aria-label="Close"><X size={19} /></button>
            </div>
            {error && <ErrorNotice message={error} />}
            {formError && <ErrorNotice message={formError} title="Check the required fields" />}

            <label>Doctor&apos;s name *<input value={form.doctor} onChange={(e) => setForm((p) => ({ ...p, doctor: e.target.value }))} placeholder="e.g. Dr. Ananya Rao" /></label>
            <label>Specialty<input value={form.specialty} onChange={(e) => setForm((p) => ({ ...p, specialty: e.target.value }))} placeholder="e.g. General Physician" /></label>

            <div className="form-row">
              <label>Date *<input type="date" value={form.date} min={today || undefined} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} /></label>
              <label>Time *<input type="time" value={form.time} onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))} /></label>
            </div>

            {modal === "edit" && (
              <label>Status
                <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as FormData["status"] }))}>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
            )}

            <label>Notes<textarea value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional notes…" rows={3} /></label>

            <button className="primary-button modal-submit" onClick={save} disabled={saving}>
              {saving ? "Saving…" : modal === "add" ? "Save appointment" : "Update appointment"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
