-- ============================================================
-- DeadlineAI: Auto-Confirm Users & Seed Demo Account
-- 1. Confirms all existing users (including unconfirmed accounts)
-- 2. Seeds 'demo' user with email 'demo@deadlineai.dev' and password 'Password123!'
-- 3. Installs a trigger to auto-confirm all future signups instantly
-- ============================================================

-- Step 1: Confirm all existing users immediately
UPDATE auth.users
SET email_confirmed_at = COALESCE(email_confirmed_at, now())
WHERE email_confirmed_at IS NULL;

-- Step 2: Auto-confirm trigger for all future signups
CREATE OR REPLACE FUNCTION public.auto_confirm_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Set email_confirmed_at immediately so email verification is never required
  NEW.email_confirmed_at := COALESCE(NEW.email_confirmed_at, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_auto_confirm_new_user ON auth.users;
CREATE TRIGGER tr_auto_confirm_new_user
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_new_user();

-- Step 3: Seed Demo User in auth.users & public.profiles
-- Password: Password123!
DO $$
DECLARE
  v_demo_id uuid := '00000000-0000-0000-0000-000000000001';
  v_encrypted_pw text;
BEGIN
  -- Hash 'Password123!' using pgcrypto BF (standard Supabase format)
  v_encrypted_pw := extensions.crypt('Password123!', extensions.gen_salt('bf'));

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'demo@deadlineai.dev' OR id = v_demo_id) THEN
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_demo_id,
      'authenticated',
      'authenticated',
      'demo@deadlineai.dev',
      v_encrypted_pw,
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"username":"demo","full_name":"Demo Student"}',
      now(),
      now()
    );
  ELSE
    -- If demo user already exists, ensure password and confirmation are up to date
    UPDATE auth.users
    SET encrypted_password = v_encrypted_pw,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_user_meta_data = '{"username":"demo","full_name":"Demo Student"}'
    WHERE email = 'demo@deadlineai.dev' OR id = v_demo_id;
  END IF;

  -- Ensure demo profile exists in public.profiles
  INSERT INTO public.profiles (id, username, email, full_name, created_at, updated_at)
  VALUES (
    v_demo_id,
    'demo',
    'demo@deadlineai.dev',
    'Demo Student',
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    username = 'demo',
    email = 'demo@deadlineai.dev',
    full_name = 'Demo Student',
    updated_at = now();

  -- Ensure user_settings exists
  INSERT INTO public.user_settings (user_id)
  VALUES (v_demo_id)
  ON CONFLICT (user_id) DO NOTHING;
END $$;
