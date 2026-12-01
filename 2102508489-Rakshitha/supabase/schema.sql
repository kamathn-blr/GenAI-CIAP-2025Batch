-- =========================================
-- HealthMate — Supabase Schema
-- Run this once in your Supabase SQL editor
-- =========================================

-- Appointments table
create table if not exists appointments (
  id          uuid primary key default gen_random_uuid(),
  doctor      text not null,
  specialty   text not null default 'General Consultation',
  date        date not null,
  time        time not null,
  notes       text,
  status      text not null default 'upcoming' check (status in ('upcoming', 'completed', 'cancelled')),
  created_at  timestamptz not null default now()
);

-- Medications table
create table if not exists medications (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  dosage      text not null,
  frequency   text not null default 'once_daily' check (frequency in ('once_daily', 'twice_daily', 'thrice_daily', 'weekly', 'as_needed')),
  times       text[] not null default array['08:00'],
  start_date  date not null default current_date,
  end_date    date,
  notes       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Medication logs (tracks taken status per day)
create table if not exists medication_logs (
  id            uuid primary key default gen_random_uuid(),
  medication_id uuid not null references medications(id) on delete cascade,
  dose_time     text not null,
  log_date      date not null default current_date,
  taken_at      timestamptz,
  created_at    timestamptz not null default now(),
  unique(medication_id, dose_time, log_date)
);

-- Webhooks table
create table if not exists webhooks (
  id          uuid primary key default gen_random_uuid(),
  url         text not null,
  events      text[] not null default array['*'],
  label       text,
  created_at  timestamptz not null default now()
);

-- API keys table (stores hashed keys)
create table if not exists api_keys (
  id            uuid primary key default gen_random_uuid(),
  key_prefix    text not null,
  key_hash      text not null unique,
  label         text not null default 'Default Key',
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);

-- Indexes for performance
create index if not exists idx_appointments_date on appointments(date);
create index if not exists idx_medications_active on medications(active);
create index if not exists idx_medication_logs_date on medication_logs(log_date);
create index if not exists idx_medication_logs_med_id on medication_logs(medication_id);

-- Sample data (optional — comment out if not needed)
insert into appointments (doctor, specialty, date, time, notes) values
  ('Dr. Ananya Rao', 'General Physician', current_date + 2, '10:30', 'Annual checkup'),
  ('Dr. Rahul Mehta', 'Dermatologist', current_date + 5, '16:00', 'Skin review')
on conflict do nothing;

insert into medications (name, dosage, frequency, times, start_date) values
  ('Vitamin D3', '1000 IU', 'once_daily', array['09:00'], current_date),
  ('Omega-3', '1 capsule', 'twice_daily', array['08:00', '20:00'], current_date)
on conflict do nothing;
