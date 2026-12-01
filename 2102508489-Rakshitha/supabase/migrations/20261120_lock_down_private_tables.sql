-- HealthMate security hardening.
-- Run this AFTER the original supabase/schema.sql.
-- The app accesses these tables only through server-side service-role code.
-- No anon/authenticated client policies are intentionally created here.

alter table public.appointments enable row level security;
alter table public.medications enable row level security;
alter table public.medication_logs enable row level security;
alter table public.webhooks enable row level security;
alter table public.api_keys enable row level security;

-- Revoke direct table access from public-facing roles. The service_role key used
-- only on the server bypasses RLS; never expose it to browser code.
revoke all on table public.appointments from public, anon, authenticated;
revoke all on table public.medications from public, anon, authenticated;
revoke all on table public.medication_logs from public, anon, authenticated;
revoke all on table public.webhooks from public, anon, authenticated;
revoke all on table public.api_keys from public, anon, authenticated;
