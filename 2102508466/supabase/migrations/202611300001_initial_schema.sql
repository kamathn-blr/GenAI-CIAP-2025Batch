-- NutriMate AI persistent schema. User tables use Supabase Auth UUIDs and RLS.
-- The existing Vercel API accesses its private app_kv table with service role.
create extension if not exists pgcrypto;

create table if not exists public.app_kv (
  key text primary key, value jsonb not null, expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists app_kv_updated_at_idx on public.app_kv(updated_at desc);
create index if not exists app_kv_expiry_idx on public.app_kv(expires_at) where expires_at is not null;
alter table public.app_kv enable row level security;
revoke all on public.app_kv from anon, authenticated;
grant all on public.app_kv to service_role;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text, age smallint check(age between 10 and 120),
  sex text check(sex in ('male','female','other','prefer_not_to_say')),
  height_cm numeric(5,1) check(height_cm between 80 and 250),
  weight_kg numeric(5,1) check(weight_kg between 20 and 400), target_weight_kg numeric(5,1),
  activity text, goal text, diet text, cuisine text, budget text,
  lifestyle jsonb not null default '{}'::jsonb,
  medical_restrictions text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.dietary_preferences (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  allergies text[] not null default '{}', disliked_foods text[] not null default '{}',
  preferences jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), unique(user_id)
);
create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text, plan jsonb not null, targets jsonb not null default '{}'::jsonb,
  profile jsonb, request_payload jsonb,
  warnings jsonb not null default '[]'::jsonb, source_model text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists meal_plans_user_created_idx on public.meal_plans(user_id, created_at desc);
create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  meal_plan_id uuid references public.meal_plans(id) on delete set null,
  meal jsonb not null default '{}'::jsonb, logged_date date not null default current_date,
  completed boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists meal_logs_user_date_idx on public.meal_logs(user_id, logged_date desc);
create table if not exists public.progress_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null, weight_kg numeric(5,1) check(weight_kg between 20 and 400),
  water_ml integer check(water_ml between 0 and 20000), notes text check(char_length(notes)<=1000), mood text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id, logged_date)
);
create index if not exists progress_logs_user_date_idx on public.progress_logs(user_id, logged_date desc);
create table if not exists public.chat_history (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check(role in ('user','assistant')), content text not null check(char_length(content)<=8000),
  created_at timestamptz not null default now()
);
create index if not exists chat_history_user_created_idx on public.chat_history(user_id, created_at desc);
create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  meal_plan_id uuid references public.meal_plans(id) on delete cascade,
  title text not null default 'Shopping list', items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists shopping_lists_user_created_idx on public.shopping_lists(user_id, created_at desc);
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  label text not null, key_hash text not null unique, last_used_at timestamptz,
  revoked_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.webhook_configurations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  destination text not null, events text[] not null default '{}', signing_secret_hash text not null,
  active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.webhook_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  configuration_id uuid references public.webhook_configurations(id) on delete set null,
  event text not null, destination text not null, status_code integer,
  attempt_count smallint not null default 0, response_excerpt text, created_at timestamptz not null default now()
);
create index if not exists webhook_logs_user_created_idx on public.webhook_logs(user_id, created_at desc);

create table if not exists public.rate_limit_counters (
  key text primary key, count integer not null default 0, expires_at timestamptz not null
);
alter table public.rate_limit_counters enable row level security;
revoke all on public.rate_limit_counters from anon, authenticated;
grant all on public.rate_limit_counters to service_role;
create or replace function public.increment_rate_limit(counter_key text, ttl_seconds integer)
returns integer language plpgsql security definer set search_path=public as $$
declare current_count integer;
begin
  insert into rate_limit_counters(key,count,expires_at)
  values(counter_key,1,now()+make_interval(secs=>ttl_seconds))
  on conflict(key) do update set count=rate_limit_counters.count+1,
    expires_at=greatest(rate_limit_counters.expires_at,now()+make_interval(secs=>ttl_seconds))
  returning count into current_count;
  return current_count;
end $$;
revoke all on function public.increment_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.increment_rate_limit(text,integer) to service_role;

do $$
declare t text;
begin
  foreach t in array array['profiles','dietary_preferences','meal_plans','meal_logs','progress_logs','chat_history','shopping_lists','api_keys','webhook_configurations','webhook_logs'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('drop policy if exists %I on public.%I','users manage own '||t,t);
    execute format('create policy "users manage own %s" on public.%I for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()))',t,t);
  end loop;
end $$;
grant select,insert,update,delete on public.profiles,public.dietary_preferences,public.meal_plans,
  public.meal_logs,public.progress_logs,public.chat_history,public.shopping_lists,public.api_keys,
  public.webhook_configurations,public.webhook_logs to authenticated;
grant all on all tables in schema public to service_role;
