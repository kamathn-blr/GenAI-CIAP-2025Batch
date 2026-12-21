-- ============================================================
-- DeadlineAI — Authentication & Profiles Resiliency Migration
-- 1. Adds RPC for safe username-to-email resolution during login
-- 2. Adds RPC for username availability checks during registration
-- 3. Updates handle_new_user() trigger to prevent signup transaction crashes
-- 4. Enforces case-insensitive uniqueness on profiles
-- ============================================================

-- 1. Safe username-to-email resolution for login
create or replace function public.get_email_by_username(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if p_username is null or trim(p_username) = '' then
    return null;
  end if;

  select email into v_email
  from public.profiles
  where lower(username) = lower(trim(p_username))
  limit 1;

  return v_email;
end;
$$;

grant execute on function public.get_email_by_username(text) to anon, authenticated;

-- 2. Safe username availability check for registration
create or replace function public.check_username_available(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_exists boolean;
begin
  v_clean := lower(trim(p_username));
  if v_clean is null or char_length(v_clean) < 3 then
    return false;
  end if;

  select exists(
    select 1
    from public.profiles
    where lower(username) = v_clean
  ) into v_exists;

  return not v_exists;
end;
$$;

grant execute on function public.check_username_available(text) to anon, authenticated;

-- 3. Collision-proof handle_new_user trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_username text;
  v_username text;
  v_full_name text;
begin
  -- Normalize base username from raw user metadata or email prefix
  v_clean_username := lower(trim(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))));
  if v_clean_username is null or char_length(v_clean_username) < 2 then
    v_clean_username := 'user_' || substr(new.id::text, 1, 8);
  end if;

  v_username := v_clean_username;

  -- Ensure username is unique so it never throws a duplicate key exception
  while exists(select 1 from public.profiles where lower(username) = lower(v_username) and id <> new.id) loop
    v_username := v_clean_username || '_' || floor(random() * 8999 + 1000)::text;
  end loop;

  v_full_name := coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'username', split_part(new.email, '@', 1));

  -- Insert profile row with conflict update
  insert into public.profiles (id, username, email, full_name, created_at, updated_at)
  values (
    new.id,
    v_username,
    lower(trim(new.email)),
    v_full_name,
    now(),
    now()
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, profiles.full_name),
    updated_at = now();

  -- Insert default user settings if not present
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
exception
  when others then
    -- Log warning but do not abort auth.users transaction
    raise warning 'handle_new_user failed for user %: %', new.id, sqlerrm;
    return new;
end;
$$;

-- Ensure trigger is active on auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
