-- HealthMate Phase 2: report library + extracted measurements
-- Run once in Supabase SQL Editor after your existing schema and RLS migration.
create table if not exists public.health_reports (
  id uuid primary key default gen_random_uuid(),
  file_path text not null unique,
  original_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  report_date date,
  report_type text,
  lab_name text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.health_measurements (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.health_reports(id) on delete cascade,
  metric_key text not null,
  metric_label text not null,
  value numeric not null,
  unit text not null,
  measured_at date,
  reference_range text,
  extraction_confidence text not null default 'unverified'
    check (extraction_confidence in ('unverified','confirmed','corrected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_health_reports_date on public.health_reports(report_date desc);
create index if not exists idx_health_measurements_metric_date on public.health_measurements(metric_key, measured_at desc);
alter table public.health_reports enable row level security;
alter table public.health_measurements enable row level security;
revoke all on public.health_reports from anon, authenticated;
revoke all on public.health_measurements from anon, authenticated;
