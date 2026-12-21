-- PaperGen tables (prefixed with pg_ to avoid conflicts with existing tables)

create table if not exists public.pg_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes_text text not null,
  topics jsonb not null default '[]'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.pg_api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_hash text not null unique,
  key_prefix text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.pg_webhooks (
  id uuid primary key default gen_random_uuid(),
  api_key_id uuid references public.pg_api_keys(id) on delete cascade,
  url text not null,
  secret text not null,
  events text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.pg_webhook_logs (
  id uuid primary key default gen_random_uuid(),
  webhook_id uuid not null references public.pg_webhooks(id) on delete cascade,
  event text not null,
  status_code integer,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (service role bypasses RLS; anon/authenticated have no access by default)
alter table public.pg_papers enable row level security;
alter table public.pg_api_keys enable row level security;
alter table public.pg_webhooks enable row level security;
alter table public.pg_webhook_logs enable row level security;
