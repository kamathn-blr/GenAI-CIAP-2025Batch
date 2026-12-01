"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  Clock,
  HeartPulse,
  Pill,
  Plus,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import type { Appointment, Medication, MedicationLog } from "@/lib/db";
import { getLocalDateString, requestJson } from "@/lib/client-api";
import { ErrorNotice } from "@/components/ErrorNotice";

export default function DashboardPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [today, setToday] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setToday(getLocalDateString()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!today) return;

    async function load() {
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
    }
    void load();
  }, [today, reloadKey]);

  const activeMeds = medications.filter((m) => m.active);
  const upcomingAppointments = appointments
    .filter((a) => a.date >= today && a.status !== "cancelled")
    .slice(0, 3);

  const totalDoses = activeMeds.reduce((sum, m) => sum + m.times.length, 0);
  const takenDoses = logs.filter((l) => l.taken_at && l.log_date === today).length;
  const pendingDoses = totalDoses - takenDoses;

  const nextAppt = upcomingAppointments[0];

  if (loading) {
    return (
      <div className="content">
        <div className="loading-state">
          <HeartPulse size={32} className="loading-pulse" />
          <p>Loading your health dashboard…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="content">
        <ErrorNotice message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        <div className="empty-page">
          <HeartPulse size={42} />
          <h3>Your health overview is unavailable</h3>
          <p>Reconnect to your health data to see appointments and medication schedules.</p>
          <Link href="/appointments" className="primary-button">
            <CalendarDays size={17} />
            Go to appointments
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="content" id="overview">
      {/* Welcome */}
      <section className="welcome">
        <div className="welcome-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            YOUR WELLNESS, YOUR WAY
          </div>
          <h1>
            Take care of <span>you.</span>
          </h1>
          <p>A little organisation goes a long way. Here&apos;s your health at a glance.</p>
        </div>
        <div className="welcome-actions">
          <Link href="/appointments" className="primary-button">
            <Plus size={18} />
            New appointment
          </Link>
          <Link href="/assistant" className="secondary-button">
            <Sparkles size={18} />
            Ask AI
          </Link>
        </div>
      </section>

      {/* Hero banner */}
      <section className="hero-banner">
        <div className="hero-content">
          <span className="hero-tag">
            <Activity size={14} />
            YOUR HEALTH OVERVIEW
          </span>
          <h2>
            Better health starts
            <br />
            with <span>small habits.</span>
          </h2>
          <p>Stay organised, stay consistent, and keep your wellbeing in focus.</p>
          <Link href="/reminders" className="hero-link">
            Explore your reminders
            <ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="hero-decoration" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-core">
            <HeartPulse size={48} />
          </div>
          <span className="floating-dot dot-one" />
          <span className="floating-dot dot-two" />
          <span className="floating-dot dot-three" />
        </div>
        <span className="hero-caption">HEALTHMATE / 001</span>
      </section>

      {/* Stats */}
      <section className="stats-grid">
        <StatCard
          label="Appointments"
          value={appointments.filter((a) => a.status !== "cancelled").length.toString()}
          detail="Scheduled visits"
          icon={<CalendarDays />}
          index="01"
        />
        <StatCard
          label="Medications"
          value={activeMeds.length.toString()}
          detail="Active schedules"
          icon={<Pill />}
          index="02"
        />
        <StatCard
          label="Taken today"
          value={`${takenDoses}/${totalDoses}`}
          detail="Medication checklist"
          icon={<Activity />}
          index="03"
        />
      </section>

      {/* Dashboard grid */}
      <section className="dashboard-grid">
        {/* Upcoming appointments */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <span className="panel-kicker">YOUR CALENDAR</span>
              <h3>Upcoming appointments</h3>
            </div>
            <Link href="/appointments" className="subtle-link">
              View all <ArrowUpRight size={14} />
            </Link>
          </div>

          <div className="appointment-list">
            {upcomingAppointments.length === 0 && (
              <div className="empty-state">
                <CalendarDays size={24} />
                <p>No upcoming appointments.</p>
                <Link href="/appointments" className="empty-action">
                  Schedule your first visit
                </Link>
              </div>
            )}
            {upcomingAppointments.map((appt, i) => (
              <div className="appointment-item" key={appt.id}>
                <div className="date-block">
                  <span>
                    {new Date(appt.date + "T12:00:00").toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}
                  </span>
                  <strong>{new Date(appt.date + "T12:00:00").getDate()}</strong>
                </div>
                <div className="appointment-info">
                  <strong>{appt.doctor}</strong>
                  <span>{appt.specialty}</span>
                  <small>
                    <Clock size={12} />
                    {appt.time}
                  </small>
                </div>
                <span className="appointment-number">{String(i + 1).padStart(2, "0")}</span>
              </div>
            ))}
          </div>

          <Link href="/appointments" className="add-row">
            <Plus size={16} />
            Schedule another visit
          </Link>
        </div>

        {/* Medication tracker */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <span className="panel-kicker">DAILY ROUTINE</span>
              <h3>Today&apos;s medications</h3>
            </div>
            <span className="progress-count">
              {takenDoses}/{totalDoses} DONE
            </span>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${totalDoses ? (takenDoses / totalDoses) * 100 : 0}%` }}
            />
          </div>

          <div className="medication-list">
            {activeMeds.length === 0 && (
              <div className="empty-state">
                <Pill size={24} />
                <p>No active medications.</p>
                <Link href="/medications" className="empty-action">
                  Add a medication
                </Link>
              </div>
            )}
            {activeMeds.slice(0, 4).map((med) => {
              const isTaken = logs.some(
                (l) => l.medication_id === med.id && l.taken_at && l.log_date === today
              );
              return (
                <div className="medication-item" key={med.id}>
                  <div className="pill-icon">
                    <Pill size={18} />
                  </div>
                  <div className="medication-info">
                    <strong>{med.name}</strong>
                    <span>{med.dosage} · {med.times.join(", ")}</span>
                  </div>
                  <span className={`taken-badge ${isTaken ? "is-taken" : ""}`}>
                    {isTaken ? <><Check size={13} /> Taken</> : "Pending"}
                  </span>
                </div>
              );
            })}
          </div>

          <Link href="/medications" className="add-row">
            <Plus size={16} />
            Manage medications
          </Link>
        </div>
      </section>

      {/* Reminder strip */}
      {pendingDoses > 0 && (
        <section className="reminder-strip">
          <div className="reminder-icon">
            <Bell size={20} />
          </div>
          <div className="reminder-copy">
            <strong>Your next step matters.</strong>
            <p>You have {pendingDoses} pending medication dose{pendingDoses !== 1 ? "s" : ""} today.</p>
          </div>
          <Link href="/reminders">
            Review reminders <ArrowUpRight size={15} />
          </Link>
        </section>
      )}

      {/* Next appointment highlight */}
      {nextAppt && (
        <section className="next-appt-banner">
          <div className="next-appt-icon">
            <Stethoscope size={22} />
          </div>
          <div className="next-appt-info">
            <span className="panel-kicker">NEXT APPOINTMENT</span>
            <strong>{nextAppt.doctor}</strong>
            <p>{nextAppt.specialty} · {new Date(nextAppt.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} at {nextAppt.time}</p>
          </div>
          <Link href="/appointments" className="subtle-link">
            View details <ArrowUpRight size={14} />
          </Link>
        </section>
      )}

      <footer className="footer">
        <span>HEALTHMATE © 2026</span>
        <span>MADE FOR YOUR WELLBEING <HeartPulse size={13} /></span>
      </footer>
    </div>
  );
}

function StatCard({
  label,
  value,
  detail,
  icon,
  index,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  index: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon">{icon}</div>
      </div>
      <div className="stat-bottom">
        <div>
          <h2>{value}</h2>
          <p>{detail}</p>
        </div>
        <span className="stat-index">{index}</span>
      </div>
    </div>
  );
}
