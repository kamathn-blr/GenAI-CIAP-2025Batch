-- ============================================================
-- DeadlineAI — Initial Supabase Schema Migration
-- Migrated from SQLAlchemy/SQLite models
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ============================================================
-- PROFILES (extends auth.users — created on signup trigger)
-- ============================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text unique not null,
  email       text unique not null,
  full_name   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Public user profiles, one per auth.users row';

-- ============================================================
-- TASKS
-- ============================================================
create table if not exists public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles(id) on delete cascade,
  title              text not null check (char_length(title) > 0 and char_length(title) <= 200),
  description        text,
  subject            text not null default 'General',
  priority           text not null default 'Medium'
                       check (priority in ('Critical', 'High', 'Medium', 'Low')),
  status             text not null default 'Pending'
                       check (status in ('Pending', 'In Progress', 'Completed')),
  deadline           timestamptz,
  estimated_duration integer default 60,            -- minutes
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists tasks_user_id_idx    on public.tasks(user_id);
create index if not exists tasks_status_idx     on public.tasks(status);
create index if not exists tasks_deadline_idx   on public.tasks(deadline);
create index if not exists tasks_subject_idx    on public.tasks(subject);

-- ============================================================
-- ASSIGNMENTS
-- ============================================================
create table if not exists public.assignments (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  title                 text not null check (char_length(title) > 0 and char_length(title) <= 200),
  subject               text not null check (char_length(subject) > 0),
  description           text,
  submission_deadline   timestamptz not null,
  difficulty            text not null default 'Medium'
                          check (difficulty in ('Easy', 'Medium', 'Hard')),
  priority              text not null default 'High'
                          check (priority in ('Critical', 'High', 'Medium', 'Low')),
  status                text not null default 'Pending'
                          check (status in ('Pending', 'In Progress', 'Completed')),
  completion_percentage integer not null default 0
                          check (completion_percentage >= 0 and completion_percentage <= 100),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists assignments_user_id_idx            on public.assignments(user_id);
create index if not exists assignments_status_idx             on public.assignments(status);
create index if not exists assignments_submission_deadline_idx on public.assignments(submission_deadline);
create index if not exists assignments_subject_idx            on public.assignments(subject);

-- ============================================================
-- SUBTASKS (shared between tasks and assignments)
-- ============================================================
create table if not exists public.subtasks (
  id                 uuid primary key default gen_random_uuid(),
  task_id            uuid references public.tasks(id) on delete cascade,
  assignment_id      uuid references public.assignments(id) on delete cascade,
  title              text not null check (char_length(title) > 0 and char_length(title) <= 255),
  description        text,
  estimated_duration integer default 30,            -- minutes
  target_date        timestamptz,
  is_completed       boolean not null default false,
  order_index        integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint subtasks_parent_check check (
    (task_id is not null and assignment_id is null) or
    (task_id is null and assignment_id is not null)
  )
);

create index if not exists subtasks_task_id_idx       on public.subtasks(task_id);
create index if not exists subtasks_assignment_id_idx on public.subtasks(assignment_id);

-- ============================================================
-- STUDY PLANS
-- ============================================================
create table if not exists public.study_plans (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles(id) on delete cascade,
  title                text not null,
  target_date_range    text,
  study_hours_per_day  numeric(4,2) not null default 3.0,
  preferred_time       text default 'Evening',
  raw_ai_response      text,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now()
);

create index if not exists study_plans_user_id_idx on public.study_plans(user_id);

-- ============================================================
-- STUDY SESSIONS
-- ============================================================
create table if not exists public.study_sessions (
  id                uuid primary key default gen_random_uuid(),
  study_plan_id     uuid not null references public.study_plans(id) on delete cascade,
  user_id           uuid not null references public.profiles(id) on delete cascade,
  day_of_week       text not null,
  date_str          text,                            -- YYYY-MM-DD
  start_time        text not null,                   -- e.g. "09:00 AM"
  end_time          text not null,                   -- e.g. "10:30 AM"
  subject           text not null,
  topic_or_activity text,
  is_completed      boolean not null default false,
  created_at        timestamptz not null default now()
);

create index if not exists study_sessions_plan_id_idx  on public.study_sessions(study_plan_id);
create index if not exists study_sessions_user_id_idx  on public.study_sessions(user_id);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  message      text not null,
  type         text not null default 'info'
                 check (type in ('deadline', 'overdue', 'assignment', 'study', 'info')),
  is_read      boolean not null default false,
  related_id   uuid,
  related_type text check (related_type in ('task', 'assignment', 'study_plan', null)),
  created_at   timestamptz not null default now()
);

create index if not exists notifications_user_id_idx on public.notifications(user_id);
create index if not exists notifications_is_read_idx on public.notifications(is_read);

-- ============================================================
-- CHAT MESSAGES (AI Assistant conversation history)
-- ============================================================
create table if not exists public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_id_idx    on public.chat_messages(user_id);
create index if not exists chat_messages_created_at_idx on public.chat_messages(created_at);

-- ============================================================
-- USER SETTINGS
-- ============================================================
create table if not exists public.user_settings (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid unique not null references public.profiles(id) on delete cascade,
  display_name          text,
  theme                 text not null default 'light' check (theme in ('light', 'dark')),
  default_study_hours   numeric(4,2) not null default 3.0,
  preferred_study_time  text not null default 'Evening',
  notify_deadline_days  integer not null default 2,
  notify_overdue        boolean not null default true,
  timezone              text not null default 'Asia/Kolkata',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ============================================================
-- TRIGGERS: auto-update updated_at columns
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger set_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create trigger set_assignments_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

create trigger set_subtasks_updated_at
  before update on public.subtasks
  for each row execute function public.set_updated_at();

create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ============================================================
-- TRIGGER: create profile + settings on new auth.users signup
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Insert profile row
  insert into public.profiles (id, username, email, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  -- Insert default settings row
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- Drop existing trigger if present, then recreate
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
