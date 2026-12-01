-- HealthMate Phase 3: per-patient data, profiles, vitals, webhook signing/log.
-- Run ONCE in the Supabase SQL Editor (after schema.sql and the earlier migrations).
-- Safe to re-run: every statement is idempotent.

-- 1. Patient profile (filled in on first sign-in) ---------------------------
create table if not exists public.patient_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  date_of_birth date,
  gender text,
  height_cm numeric,
  weight_kg numeric,
  blood_group text,
  conditions text,
  allergies text,
  current_medications text,
  phone text,
  email_reminders boolean not null default true,
  profile_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Make existing tables per-user ------------------------------------------
alter table public.appointments    add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.medications     add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.medication_logs add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.webhooks        add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.webhooks        add column if not exists secret text not null default encode(gen_random_bytes(24), 'hex');
alter table public.api_keys        add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.health_reports  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- Measurements: reports AND manual vitals share one table so trends are simple.
alter table public.health_measurements add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.health_measurements add column if not exists source text not null default 'report';
alter table public.health_measurements alter column report_id drop not null;
do $$ begin
  alter table public.health_measurements add constraint health_measurements_source_check check (source in ('report','manual','profile'));
exception when duplicate_object then null; end $$;

create index if not exists idx_appointments_user on public.appointments(user_id, date);
create index if not exists idx_medications_user on public.medications(user_id);
create index if not exists idx_logs_user_date on public.medication_logs(user_id, log_date);
create index if not exists idx_reports_user on public.health_reports(user_id, created_at desc);
create index if not exists idx_measurements_user_metric on public.health_measurements(user_id, metric_key, measured_at desc);

-- 3. Webhook delivery log ----------------------------------------------------
create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  webhook_id uuid references public.webhooks(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  event text not null,
  success boolean not null,
  status_code int,
  attempts int not null default 1,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists idx_deliveries_user on public.webhook_deliveries(user_id, created_at desc);

-- 4. Lock everything down: only the server (service role) can touch these -----
alter table public.patient_profiles enable row level security;
alter table public.webhook_deliveries enable row level security;
revoke all on public.patient_profiles from anon, authenticated;
revoke all on public.webhook_deliveries from anon, authenticated;
