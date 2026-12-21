-- ============================================================
-- DeadlineAI — Row Level Security Policies
-- Every user-owned table is protected by auth.uid()
-- ============================================================

-- ============================================================
-- PROFILES
-- ============================================================
alter table public.profiles enable row level security;

create policy "profiles: users can read own profile"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = id );

create policy "profiles: users can update own profile"
  on public.profiles for update
  to authenticated
  using ( (select auth.uid()) = id )
  with check ( (select auth.uid()) = id );

-- INSERT handled exclusively by the handle_new_user trigger (SECURITY DEFINER)
-- No manual INSERT policy needed for authenticated users.

-- ============================================================
-- TASKS
-- ============================================================
alter table public.tasks enable row level security;

create policy "tasks: select own"
  on public.tasks for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "tasks: insert own"
  on public.tasks for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "tasks: update own"
  on public.tasks for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "tasks: delete own"
  on public.tasks for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- ASSIGNMENTS
-- ============================================================
alter table public.assignments enable row level security;

create policy "assignments: select own"
  on public.assignments for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "assignments: insert own"
  on public.assignments for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "assignments: update own"
  on public.assignments for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "assignments: delete own"
  on public.assignments for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- SUBTASKS (ownership derived via task or assignment join)
-- ============================================================
alter table public.subtasks enable row level security;

create policy "subtasks: select own (via task)"
  on public.subtasks for select
  to authenticated
  using (
    (task_id is not null and exists (
      select 1 from public.tasks
      where tasks.id = subtasks.task_id
        and tasks.user_id = (select auth.uid())
    ))
    or
    (assignment_id is not null and exists (
      select 1 from public.assignments
      where assignments.id = subtasks.assignment_id
        and assignments.user_id = (select auth.uid())
    ))
  );

create policy "subtasks: insert own"
  on public.subtasks for insert
  to authenticated
  with check (
    (task_id is not null and exists (
      select 1 from public.tasks
      where tasks.id = task_id
        and tasks.user_id = (select auth.uid())
    ))
    or
    (assignment_id is not null and exists (
      select 1 from public.assignments
      where assignments.id = assignment_id
        and assignments.user_id = (select auth.uid())
    ))
  );

create policy "subtasks: update own"
  on public.subtasks for update
  to authenticated
  using (
    (task_id is not null and exists (
      select 1 from public.tasks
      where tasks.id = subtasks.task_id
        and tasks.user_id = (select auth.uid())
    ))
    or
    (assignment_id is not null and exists (
      select 1 from public.assignments
      where assignments.id = subtasks.assignment_id
        and assignments.user_id = (select auth.uid())
    ))
  )
  with check (
    (task_id is not null and exists (
      select 1 from public.tasks
      where tasks.id = task_id
        and tasks.user_id = (select auth.uid())
    ))
    or
    (assignment_id is not null and exists (
      select 1 from public.assignments
      where assignments.id = assignment_id
        and assignments.user_id = (select auth.uid())
    ))
  );

create policy "subtasks: delete own"
  on public.subtasks for delete
  to authenticated
  using (
    (task_id is not null and exists (
      select 1 from public.tasks
      where tasks.id = subtasks.task_id
        and tasks.user_id = (select auth.uid())
    ))
    or
    (assignment_id is not null and exists (
      select 1 from public.assignments
      where assignments.id = subtasks.assignment_id
        and assignments.user_id = (select auth.uid())
    ))
  );

-- ============================================================
-- STUDY PLANS
-- ============================================================
alter table public.study_plans enable row level security;

create policy "study_plans: select own"
  on public.study_plans for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "study_plans: insert own"
  on public.study_plans for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "study_plans: update own"
  on public.study_plans for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "study_plans: delete own"
  on public.study_plans for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- STUDY SESSIONS
-- ============================================================
alter table public.study_sessions enable row level security;

create policy "study_sessions: select own"
  on public.study_sessions for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "study_sessions: insert own"
  on public.study_sessions for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "study_sessions: update own"
  on public.study_sessions for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "study_sessions: delete own"
  on public.study_sessions for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
alter table public.notifications enable row level security;

create policy "notifications: select own"
  on public.notifications for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "notifications: insert own"
  on public.notifications for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "notifications: update own"
  on public.notifications for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "notifications: delete own"
  on public.notifications for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- CHAT MESSAGES
-- ============================================================
alter table public.chat_messages enable row level security;

create policy "chat_messages: select own"
  on public.chat_messages for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "chat_messages: insert own"
  on public.chat_messages for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "chat_messages: delete own"
  on public.chat_messages for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- ============================================================
-- USER SETTINGS
-- ============================================================
alter table public.user_settings enable row level security;

create policy "user_settings: select own"
  on public.user_settings for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "user_settings: insert own"
  on public.user_settings for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "user_settings: update own"
  on public.user_settings for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

-- ============================================================
-- GRANT table access to authenticated role for Data API
-- ============================================================
grant select, insert, update, delete on public.profiles        to authenticated;
grant select, insert, update, delete on public.tasks           to authenticated;
grant select, insert, update, delete on public.assignments     to authenticated;
grant select, insert, update, delete on public.subtasks        to authenticated;
grant select, insert, update, delete on public.study_plans     to authenticated;
grant select, insert, update, delete on public.study_sessions  to authenticated;
grant select, insert, update, delete on public.notifications   to authenticated;
grant select, insert, update, delete on public.chat_messages   to authenticated;
grant select, insert, update, delete on public.user_settings   to authenticated;
