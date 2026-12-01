"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle, Bell, CalendarDays, Check, Clock, Pill,
} from "lucide-react";
import type { Appointment, Medication, MedicationLog } from "@/lib/db";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { ErrorNotice } from "@/components/ErrorNotice";

type ReminderItem =
  | { kind: "appointment"; urgency: "overdue" | "today" | "soon" | "upcoming"; appt: Appointment; date: string }
  | { kind: "medication"; urgency: "overdue" | "today"; med: Medication; doseTime: string; taken: boolean; date: string };

export default function RemindersPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [today, setToday] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const [pendingDose, setPendingDose] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!today) return;
    setLoading(true);
    setError("");
    try {
      const [apptData, medData, logData] = await Promise.all([
        requestJson<{ appointments?: Appointment[] }>("/api/internal/appointments"),
        requestJson<{ medications?: Medication[] }>("/api/internal/medications"),
        requestJson<{ logs?: MedicationLog[] }>(`/api/internal/logs?date=${today}`),
      ]);
      setAppointments(apptData.appointments ?? []);
      setMedications(medData.medications ?? []);
      setLogs(logData.logs ?? []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const current = new Date();
      setToday(getLocalDateString(current));
      setNow(current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!today) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load, today]);

  async function markDose(med: Medication, doseTime: string, taken: boolean) {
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

  // Build reminder list
  const reminders: ReminderItem[] = [];
  // Appointments (next 14 days + overdue)
  for (const appt of appointments) {
    if (appt.status === "cancelled" || appt.status === "completed") continue;
    const diffDays = Math.ceil((new Date(appt.date).getTime() - new Date(today).getTime()) / 86400000);

    let urgency: "overdue" | "today" | "soon" | "upcoming";
    if (appt.date < today) urgency = "overdue";
    else if (appt.date === today) urgency = "today";
    else if (diffDays <= 3) urgency = "soon";
    else if (diffDays <= 14) urgency = "upcoming";
    else continue;

    reminders.push({ kind: "appointment", urgency, appt, date: appt.date });
  }

  // Medications — today's pending doses
  for (const med of medications.filter((m) => m.active)) {
    for (const doseTime of med.times) {
      const taken = logs.some((l) => l.medication_id === med.id && l.dose_time === doseTime && l.taken_at && l.log_date === today);
      const doseDateTime = new Date(today + "T" + doseTime);
      const isOverdue = !taken && now !== null && doseDateTime < now;
      reminders.push({
        kind: "medication",
        urgency: isOverdue ? "overdue" : "today",
        med,
        doseTime,
        taken,
        date: today,
      });
    }
  }

  // Sort: overdue first, then today, then upcoming
  const urgencyOrder = { overdue: 0, today: 1, soon: 2, upcoming: 3 };
  reminders.sort((a, b) => {
    if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    return a.date.localeCompare(b.date);
  });

  const overdue = reminders.filter((r) => r.urgency === "overdue");
  const todayItems = reminders.filter((r) => r.urgency === "today");
  const upcoming = reminders.filter((r) => r.urgency === "soon" || r.urgency === "upcoming");

  return (
    <div className="content">
      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      <section className="page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />STAY ON TRACK</div>
          <h1>Reminders</h1>
          <p>Your upcoming appointments and pending medication doses at a glance.</p>
        </div>
        <div className="reminder-summary-chips">
          {overdue.length > 0 && <span className="chip chip-red"><AlertCircle size={13} /> {overdue.length} overdue</span>}
          <span className="chip chip-amber"><Clock size={13} /> {todayItems.length} today</span>
          <span className="chip chip-teal"><CalendarDays size={13} /> {upcoming.length} upcoming</span>
        </div>
      </section>

      {loading ? (
        <div className="loading-state"><Bell size={28} className="loading-pulse" /><p>Loading reminders…</p></div>
      ) : error ? (
        <div className="empty-page">
          <Bell size={42} />
          <h3>Reminders are unavailable</h3>
          <p>Reconnect to your health data to see your upcoming reminders.</p>
        </div>
      ) : reminders.length === 0 ? (
        <div className="empty-page">
          <Bell size={48} />
          <h3>All clear!</h3>
          <p>No pending reminders. You&apos;re all caught up. 🎉</p>
        </div>
      ) : (
        <div className="reminder-feed">
          {overdue.length > 0 && (
            <ReminderGroup title="Overdue" color="overdue" items={overdue} onMarkDose={markDose} pendingDose={pendingDose} />
          )}
          {todayItems.length > 0 && (
            <ReminderGroup title="Today" color="today" items={todayItems} onMarkDose={markDose} pendingDose={pendingDose} />
          )}
          {upcoming.length > 0 && (
            <ReminderGroup title="Upcoming" color="upcoming" items={upcoming} onMarkDose={markDose} pendingDose={pendingDose} />
          )}
        </div>
      )}
    </div>
  );
}

function ReminderGroup({
  title,
  color,
  items,
  onMarkDose,
  pendingDose,
}: {
  title: string;
  color: "overdue" | "today" | "upcoming";
  items: ReminderItem[];
  onMarkDose: (med: Medication, doseTime: string, taken: boolean) => void;
  pendingDose: string | null;
}) {
  return (
    <div className={`reminder-group reminder-group-${color}`}>
      <h3 className="reminder-group-title">
        <span className={`reminder-group-dot dot-${color}`} />
        {title}
        <span className="reminder-group-count">{items.length}</span>
      </h3>
      <div className="reminder-items">
        {items.map((item, i) => {
          if (item.kind === "appointment") {
            const dateStr = new Date(item.appt.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
            return (
              <div key={`a-${item.appt.id}-${i}`} className={`reminder-item reminder-appt urgency-${item.urgency}`}>
                <div className="reminder-item-icon"><CalendarDays size={18} /></div>
                <div className="reminder-item-body">
                  <strong>{item.appt.doctor}</strong>
                  <span>{item.appt.specialty}</span>
                  <div className="reminder-item-meta">
                    <span><CalendarDays size={12} /> {dateStr}</span>
                    <span><Clock size={12} /> {item.appt.time}</span>
                  </div>
                </div>
                <span className={`urgency-badge urgency-${item.urgency}`}>
                  {item.urgency === "overdue" ? "Overdue" : item.urgency === "today" ? "Today" : item.urgency === "soon" ? "Soon" : "Upcoming"}
                </span>
              </div>
            );
          } else {
            return (
              <div key={`m-${item.med.id}-${item.doseTime}-${i}`} className={`reminder-item reminder-med urgency-${item.urgency} ${item.taken ? "reminder-taken" : ""}`}>
                <div className="reminder-item-icon"><Pill size={18} /></div>
                <div className="reminder-item-body">
                  <strong>{item.med.name}</strong>
                  <span>{item.med.dosage}</span>
                  <div className="reminder-item-meta">
                    <span><Clock size={12} /> {item.doseTime}</span>
                  </div>
                </div>
                <button
                  className={`taken-button ${item.taken ? "is-taken" : ""}`}
                  onClick={() => onMarkDose(item.med, item.doseTime, !item.taken)}
                  disabled={pendingDose === `${item.med.id}:${item.doseTime}`}
                  aria-pressed={item.taken}
                >
                  {pendingDose === `${item.med.id}:${item.doseTime}`
                    ? "Saving…"
                    : item.taken ? <><Check size={13} /> Taken</> : "Mark taken"}
                </button>
              </div>
            );
          }
        })}
      </div>
    </div>
  );
}
