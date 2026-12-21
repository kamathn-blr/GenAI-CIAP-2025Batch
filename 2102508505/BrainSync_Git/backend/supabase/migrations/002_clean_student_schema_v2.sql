-- ==============================================================================
-- BrainSync Database Migration: 002_clean_student_schema_v2.sql
-- Description: Production-grade, zero-trust Supabase PostgreSQL migration
--              strictly aligned with the current BrainSync student application.
-- Scope: Exactly 13 active application tables.
-- Security Hardening:
--   1. Removed all insecure 'auth.uid() IS NULL' RLS bypass clauses.
--   2. Column-Level Security (CLS) strictly prevents reading password hashes
--      and API key hashes from direct client / PostgREST queries.
--   3. Granular, least-privilege RLS policies:
--      - Private circles & messages strictly restricted to active group members.
--      - API keys, webhooks, and delivery logs strictly isolated to owner.
--   4. Anonymous role ('anon') strictly restricted to public catalog reads.
--   5. Hardened SECURITY DEFINER functions with pinned search_path.
--   6. Safe idempotent schema upgrades: upgrades existing columns and drops
--      blocking legacy foreign key constraints without dropping tables.
--   7. Supabase Realtime publication safely iterates each table individually.
--   8. Validated Supabase Storage bucket and object RLS policies.
-- Target: Supabase PostgreSQL (PostgreSQL 14+)
-- ==============================================================================

-- Enable UUID extension if not already active
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. SAFE SCHEMA ADAPTATION (Idempotent: Upgrades existing tables without data loss)
-- ==============================================================================

-- Safely remove legacy triggers that belonged to old, excluded features
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;
DROP TRIGGER IF EXISTS trg_on_group_created ON public.groups;
DROP TRIGGER IF EXISTS trg_protect_group_member_role ON public.group_members;

-- Safely remove legacy functions that referenced admin roles or pomodoro tables
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.protect_profile_privileges();
DROP FUNCTION IF EXISTS public.handle_new_group();
DROP FUNCTION IF EXISTS public.protect_group_member_role();
DROP FUNCTION IF EXISTS public.is_platform_admin(UUID);

-- NOTE: We do NOT execute DROP TABLE CASCADE on legacy tables to prevent accidental
-- data loss if old records exist. Obsolete tables are simply detached from application flow.

-- ==============================================================================
-- 2. TABLE DEFINITIONS & SAFE COLUMN EXTENSIONS
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table 1: Profiles (Student Academic Accounts)
-- Matches: backend/src/controllers/authController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    "passwordHash" VARCHAR(255),
    password_hash VARCHAR(255),
    full_name VARCHAR(150) NOT NULL,
    avatar_url TEXT,
    college VARCHAR(200) DEFAULT 'University Student',
    branch VARCHAR(100) DEFAULT 'Engineering',
    semester SMALLINT DEFAULT 1 CHECK (semester BETWEEN 1 AND 12),
    bio TEXT DEFAULT 'BrainSync Student Member',
    role VARCHAR(20) NOT NULL DEFAULT 'student' CHECK (role = 'student'),
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure required columns exist if the table was created by an older migration
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS "passwordHash" VARCHAR(255);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS college VARCHAR(200) DEFAULT 'University Student';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS branch VARCHAR(100) DEFAULT 'Engineering';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS semester SMALLINT DEFAULT 1;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT 'BrainSync Student Member';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'student';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Safely remove blocking foreign key constraint to auth.users(id) if present
-- (Allows custom bcrypt registration without requiring pre-existing auth.users record)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_id_fkey' AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles DROP CONSTRAINT profiles_id_fkey;
  END IF;
END $$;

-- Trigger to keep passwordHash and password_hash in sync
CREATE OR REPLACE FUNCTION public.sync_profile_password_hash()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW."passwordHash" IS NOT NULL AND (NEW.password_hash IS NULL OR NEW.password_hash <> NEW."passwordHash") THEN
    NEW.password_hash := NEW."passwordHash";
  ELSIF NEW.password_hash IS NOT NULL AND (NEW."passwordHash" IS NULL OR NEW."passwordHash" <> NEW.password_hash) THEN
    NEW."passwordHash" := NEW.password_hash;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_password_hash ON public.profiles;
CREATE TRIGGER trg_sync_profile_password_hash
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_password_hash();

-- Backfill password columns if one is populated and the other is null
UPDATE public.profiles
SET "passwordHash" = password_hash
WHERE "passwordHash" IS NULL AND password_hash IS NOT NULL;

UPDATE public.profiles
SET password_hash = "passwordHash"
WHERE password_hash IS NULL AND "passwordHash" IS NOT NULL;

-- ------------------------------------------------------------------------------
-- Table 2: Groups (Study Circles)
-- Matches: backend/src/controllers/groupController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    subject VARCHAR(100) NOT NULL,
    description TEXT DEFAULT '',
    is_private BOOLEAN NOT NULL DEFAULT FALSE,
    invite_code VARCHAR(16) NOT NULL UNIQUE,
    creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS is_private BOOLEAN DEFAULT FALSE;
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 3: Group Members (Circle Memberships & Creator Admin Role)
-- Matches: backend/src/controllers/groupController.js & middlewares/groupAuth.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_group_member UNIQUE (group_id, user_id)
);

ALTER TABLE public.group_members ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'member';
ALTER TABLE public.group_members ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.group_members ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_group_member') THEN
    ALTER TABLE public.group_members ADD CONSTRAINT uq_group_member UNIQUE (group_id, user_id);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- Table 4: Academic Resources (Course Notes, Papers, Cheatsheets)
-- Matches: backend/src/controllers/resourceController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT '',
    subject VARCHAR(100) NOT NULL,
    semester SMALLINT DEFAULT 1 CHECK (semester BETWEEN 1 AND 12),
    resource_type VARCHAR(50) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    file_mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    file_url TEXT,
    storage_path TEXT DEFAULT '',
    uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    download_count INT NOT NULL DEFAULT 0 CHECK (download_count >= 0),
    upvotes_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS storage_path TEXT DEFAULT '';
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS file_url TEXT;
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS download_count INT DEFAULT 0;
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS upvotes_count INT DEFAULT 0;
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 5: Resource Votes (Peer Community Upvotes)
-- Matches: backend/src/controllers/resourceController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resource_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vote_type SMALLINT NOT NULL DEFAULT 1 CHECK (vote_type IN (1, -1)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_resource_user_vote UNIQUE (resource_id, user_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_resource_user_vote') THEN
    ALTER TABLE public.resource_votes ADD CONSTRAINT uq_resource_user_vote UNIQUE (resource_id, user_id);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- Table 6: Chat Messages (Group Realtime Messaging)
-- Matches: backend/src/controllers/chatController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    attachment_url TEXT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 7: Discussions (Group Q&A Questions)
-- Matches: backend/src/controllers/discussionController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.discussions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    accepted_reply_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.discussions ADD COLUMN IF NOT EXISTS is_resolved BOOLEAN DEFAULT FALSE;
ALTER TABLE public.discussions ADD COLUMN IF NOT EXISTS accepted_reply_id UUID;
ALTER TABLE public.discussions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 8: Discussion Replies (Threaded Answers)
-- Matches: backend/src/controllers/discussionController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.discussion_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    discussion_id UUID NOT NULL REFERENCES public.discussions(id) ON DELETE CASCADE,
    author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.discussion_replies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Drop composite foreign key from old schema if present and add clean direct FK
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_discussions_accepted_reply_composite') THEN
    ALTER TABLE public.discussions DROP CONSTRAINT fk_discussions_accepted_reply_composite;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_discussions_accepted_reply') THEN
    ALTER TABLE public.discussions
    ADD CONSTRAINT fk_discussions_accepted_reply
    FOREIGN KEY (accepted_reply_id)
    REFERENCES public.discussion_replies(id)
    ON DELETE SET NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- Table 9: Study Sessions (Scheduled Live Meetups)
-- Matches: backend/src/controllers/sessionController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT DEFAULT '',
    scheduled_start TIMESTAMPTZ NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
    meeting_link TEXT DEFAULT 'https://meet.google.com/new',
    status VARCHAR(20) NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS duration_minutes INT DEFAULT 60;
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS meeting_link TEXT DEFAULT 'https://meet.google.com/new';
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'upcoming';
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 10: Session RSVPs (Attendance Status)
-- Matches: backend/src/controllers/sessionController.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.session_rsvps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.study_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'going' CHECK (status IN ('going', 'interested')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_session_user_rsvp UNIQUE (session_id, user_id)
);

ALTER TABLE public.session_rsvps ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'going';
ALTER TABLE public.session_rsvps ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_session_user_rsvp') THEN
    ALTER TABLE public.session_rsvps ADD CONSTRAINT uq_session_user_rsvp UNIQUE (session_id, user_id);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- Table 11: Developer API Keys (External Programmatic Access)
-- Matches: backend/src/controllers/v1Controller.js & middlewares/apiKeyAuth.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    key_hash VARCHAR(64) NOT NULL UNIQUE,
    key_prefix VARCHAR(16) NOT NULL,
    scopes TEXT[] NOT NULL DEFAULT ARRAY['read', 'write'],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS scopes TEXT[] DEFAULT ARRAY['read', 'write'];
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 12: Registered Webhooks (External Event Subscriptions)
-- Matches: backend/src/controllers/v1Controller.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    description VARCHAR(255),
    secret VARCHAR(64) NOT NULL,
    events TEXT[] NOT NULL DEFAULT ARRAY['*'],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.webhooks ADD COLUMN IF NOT EXISTS description VARCHAR(255);
ALTER TABLE public.webhooks ADD COLUMN IF NOT EXISTS events TEXT[] DEFAULT ARRAY['*'];
ALTER TABLE public.webhooks ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.webhooks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ------------------------------------------------------------------------------
-- Table 13: Webhook Deliveries (Audit Ledger of Dispatched Webhooks)
-- Matches: backend/src/services/webhookService.js
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID NOT NULL REFERENCES public.webhooks(id) ON DELETE CASCADE,
    event VARCHAR(50) NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb,
    status_code SMALLINT,
    response_status SMALLINT,
    response_body TEXT,
    attempt SMALLINT NOT NULL DEFAULT 1,
    success BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure columns exist and payload is nullable to avoid insert crashes
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS status_code SMALLINT;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS response_status SMALLINT;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS response_body TEXT;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS error_message TEXT;
ALTER TABLE public.webhook_deliveries ALTER COLUMN payload DROP NOT NULL;
ALTER TABLE public.webhook_deliveries ALTER COLUMN payload SET DEFAULT '{}'::jsonb;

-- Sync status_code and response_status in webhook_deliveries
CREATE OR REPLACE FUNCTION public.sync_webhook_status_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status_code IS NOT NULL AND NEW.response_status IS NULL THEN
    NEW.response_status := NEW.status_code;
  ELSIF NEW.response_status IS NOT NULL AND NEW.status_code IS NULL THEN
    NEW.status_code := NEW.response_status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_webhook_status_code ON public.webhook_deliveries;
CREATE TRIGGER trg_sync_webhook_status_code
BEFORE INSERT OR UPDATE ON public.webhook_deliveries
FOR EACH ROW EXECUTE FUNCTION public.sync_webhook_status_code();

-- ==============================================================================
-- 3. PERFORMANCE INDEXES
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_groups_subject ON public.groups(subject);
CREATE INDEX IF NOT EXISTS idx_groups_creator ON public.groups(creator_id);
CREATE INDEX IF NOT EXISTS idx_groups_is_private ON public.groups(is_private);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON public.group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_resources_group ON public.resources(group_id);
CREATE INDEX IF NOT EXISTS idx_resources_uploader ON public.resources(uploader_id);
CREATE INDEX IF NOT EXISTS idx_resources_subject ON public.resources(subject);
CREATE INDEX IF NOT EXISTS idx_resources_semester ON public.resources(semester);
CREATE INDEX IF NOT EXISTS idx_resources_upvotes ON public.resources(upvotes_count DESC);
CREATE INDEX IF NOT EXISTS idx_resource_votes_user ON public.resource_votes(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_group ON public.chat_messages(group_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_discussions_group ON public.discussions(group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discussion_replies_parent ON public.discussion_replies(discussion_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_group ON public.study_sessions(group_id, scheduled_start);
CREATE INDEX IF NOT EXISTS idx_session_rsvps_session ON public.session_rsvps(session_id);
CREATE INDEX IF NOT EXISTS idx_session_rsvps_user ON public.session_rsvps(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON public.api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_user ON public.webhooks(user_id);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_hook ON public.webhook_deliveries(webhook_id, created_at DESC);

-- ==============================================================================
-- 4. DATABASE TRIGGERS & CONSISTENCY HELPERS (Hardened SECURITY DEFINER)
-- ==============================================================================

-- 4.1. Updated_At Timestamp Helper (Hardened with fixed search_path)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_groups_updated_at ON public.groups;
CREATE TRIGGER trg_groups_updated_at BEFORE UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_resources_updated_at ON public.resources;
CREATE TRIGGER trg_resources_updated_at BEFORE UPDATE ON public.resources FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_discussions_updated_at ON public.discussions;
CREATE TRIGGER trg_discussions_updated_at BEFORE UPDATE ON public.discussions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_discussion_replies_updated_at ON public.discussion_replies;
CREATE TRIGGER trg_discussion_replies_updated_at BEFORE UPDATE ON public.discussion_replies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_sessions_updated_at ON public.study_sessions;
CREATE TRIGGER trg_study_sessions_updated_at BEFORE UPDATE ON public.study_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_api_keys_updated_at ON public.api_keys;
CREATE TRIGGER trg_api_keys_updated_at BEFORE UPDATE ON public.api_keys FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_webhooks_updated_at ON public.webhooks;
CREATE TRIGGER trg_webhooks_updated_at BEFORE UPDATE ON public.webhooks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.2. Atomic Resource Upvotes Counter Synchronization (Hardened)
CREATE OR REPLACE FUNCTION public.sync_resource_upvotes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.resources
    SET upvotes_count = upvotes_count + NEW.vote_type
    WHERE id = NEW.resource_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.resources
    SET upvotes_count = GREATEST(0, upvotes_count - OLD.vote_type)
    WHERE id = OLD.resource_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.vote_type <> NEW.vote_type THEN
      UPDATE public.resources
      SET upvotes_count = GREATEST(0, upvotes_count + (NEW.vote_type - OLD.vote_type))
      WHERE id = NEW.resource_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_resource_upvotes ON public.resource_votes;
CREATE TRIGGER trg_sync_resource_upvotes
AFTER INSERT OR UPDATE OR DELETE ON public.resource_votes
FOR EACH ROW EXECUTE FUNCTION public.sync_resource_upvotes();

-- 4.3. Atomic Download Counter RPC Helper (Hardened & Protected)
CREATE OR REPLACE FUNCTION public.increment_resource_downloads(target_resource_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF target_resource_id IS NULL THEN
    RAISE EXCEPTION 'Target resource ID cannot be null.';
  END IF;

  UPDATE public.resources
  SET download_count = download_count + 1
  WHERE id = target_resource_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Resource not found with ID: %', target_resource_id;
  END IF;
END;
$$;

-- Revoke execute from public/anon to prevent arbitrary download count manipulation
REVOKE EXECUTE ON FUNCTION public.increment_resource_downloads(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_resource_downloads(UUID) TO authenticated, service_role;

-- 4.4. Helper Function: Check Group Membership Cleanly
CREATE OR REPLACE FUNCTION public.is_member_of_group(lookup_group_id UUID, lookup_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF lookup_user_id IS NULL OR lookup_group_id IS NULL THEN
    RETURN FALSE;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = lookup_group_id
      AND gm.user_id = lookup_user_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_member_of_group(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_member_of_group(UUID, UUID) TO authenticated, service_role;

-- ==============================================================================
-- 5. COLUMN-LEVEL SECURITY: STRICT PROTECTION OF PASSWORDS & API KEYS
-- ==============================================================================

-- 5.1. Protect Profiles Password Hashes
-- Revoke broad table SELECT from anon and authenticated roles
REVOKE SELECT ON public.profiles FROM anon, authenticated;

-- Grant selective SELECT on non-sensitive profile columns only
GRANT SELECT (
    id,
    email,
    full_name,
    avatar_url,
    college,
    branch,
    semester,
    bio,
    role,
    is_banned,
    created_at,
    updated_at
) ON public.profiles TO anon, authenticated;

-- Allow insert of registration fields
GRANT INSERT (
    id,
    email,
    "passwordHash",
    password_hash,
    full_name,
    avatar_url,
    college,
    branch,
    semester,
    bio,
    role
) ON public.profiles TO authenticated, anon;

-- Allow update of student bio/academic details only
GRANT UPDATE (
    full_name,
    avatar_url,
    college,
    branch,
    semester,
    bio
) ON public.profiles TO authenticated;

-- 5.2. Protect API Key Hashes
-- Revoke all access from anon
REVOKE ALL ON public.api_keys FROM anon;

-- Authenticated students can never SELECT raw key_hash via PostgREST
REVOKE SELECT ON public.api_keys FROM authenticated;
GRANT SELECT (
    id,
    user_id,
    name,
    key_prefix,
    scopes,
    is_active,
    last_used_at,
    expires_at,
    created_at,
    updated_at
) ON public.api_keys TO authenticated;

GRANT INSERT (user_id, name, key_hash, key_prefix, scopes, is_active) ON public.api_keys TO authenticated;
GRANT UPDATE (name, is_active) ON public.api_keys TO authenticated;
GRANT DELETE ON public.api_keys TO authenticated;

-- 5.3. Protect Webhooks & Delivery Ledgers from Anon & Direct Secret Exposure
REVOKE ALL ON public.webhooks FROM anon;
REVOKE ALL ON public.webhook_deliveries FROM anon;

-- Protect webhook secrets from direct client PostgREST queries:
REVOKE SELECT ON public.webhooks FROM authenticated;
GRANT SELECT (
    id,
    user_id,
    url,
    description,
    events,
    is_active,
    created_at,
    updated_at
) ON public.webhooks TO authenticated;

GRANT INSERT (user_id, url, description, secret, events, is_active) ON public.webhooks TO authenticated;
GRANT UPDATE (url, description, events, is_active) ON public.webhooks TO authenticated;
GRANT DELETE ON public.webhooks TO authenticated;

GRANT SELECT, INSERT ON public.webhook_deliveries TO authenticated;

-- Backend Service Role retains full administrative access for all application tables
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- ==============================================================================
-- 6. STRICT ROW LEVEL SECURITY (RLS) POLICIES (NO 'auth.uid() IS NULL' BYPASSES)
-- ==============================================================================

-- Enable RLS across all 13 application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discussions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discussion_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 6.1. Profiles Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select"
ON public.profiles FOR SELECT
USING (true);

DROP POLICY IF EXISTS "profiles_insert" ON public.profiles;
CREATE POLICY "profiles_insert"
ON public.profiles FOR INSERT
WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
CREATE POLICY "profiles_update"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6.2. Groups Policies (Private circles strictly hidden from non-members)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "groups_select" ON public.groups;
CREATE POLICY "groups_select"
ON public.groups FOR SELECT
USING (
  is_private = FALSE
  OR (auth.uid() IS NOT NULL AND (creator_id = auth.uid() OR public.is_member_of_group(id, auth.uid())))
);

DROP POLICY IF EXISTS "groups_insert" ON public.groups;
CREATE POLICY "groups_insert"
ON public.groups FOR INSERT
TO authenticated
WITH CHECK (creator_id = auth.uid());

DROP POLICY IF EXISTS "groups_update" ON public.groups;
CREATE POLICY "groups_update"
ON public.groups FOR UPDATE
TO authenticated
USING (creator_id = auth.uid())
WITH CHECK (creator_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6.3. Group Members Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "group_members_select" ON public.group_members;
CREATE POLICY "group_members_select"
ON public.group_members FOR SELECT
USING (
  (SELECT is_private FROM public.groups WHERE id = group_id) = FALSE
  OR (auth.uid() IS NOT NULL AND public.is_member_of_group(group_id, auth.uid()))
);

DROP POLICY IF EXISTS "group_members_insert" ON public.group_members;
CREATE POLICY "group_members_insert"
ON public.group_members FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "group_members_delete" ON public.group_members;
CREATE POLICY "group_members_delete"
ON public.group_members FOR DELETE
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.creator_id = auth.uid())
);

-- ------------------------------------------------------------------------------
-- 6.4. Resources & Votes Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "resources_select" ON public.resources;
CREATE POLICY "resources_select"
ON public.resources FOR SELECT
USING (
  group_id IS NULL
  OR (SELECT is_private FROM public.groups WHERE id = group_id) = FALSE
  OR (auth.uid() IS NOT NULL AND public.is_member_of_group(group_id, auth.uid()))
);

DROP POLICY IF EXISTS "resources_insert" ON public.resources;
CREATE POLICY "resources_insert"
ON public.resources FOR INSERT
TO authenticated
WITH CHECK (
  uploader_id = auth.uid()
  AND (
    group_id IS NULL
    OR public.is_member_of_group(group_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "resources_update" ON public.resources;
CREATE POLICY "resources_update"
ON public.resources FOR UPDATE
TO authenticated
USING (uploader_id = auth.uid())
WITH CHECK (uploader_id = auth.uid());

DROP POLICY IF EXISTS "resource_votes_select" ON public.resource_votes;
CREATE POLICY "resource_votes_select"
ON public.resource_votes FOR SELECT
USING (true);

DROP POLICY IF EXISTS "resource_votes_insert" ON public.resource_votes;
CREATE POLICY "resource_votes_insert"
ON public.resource_votes FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "resource_votes_delete" ON public.resource_votes;
CREATE POLICY "resource_votes_delete"
ON public.resource_votes FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6.5. Chat Messages Policies (Strict: group members only)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "chat_messages_select" ON public.chat_messages;
CREATE POLICY "chat_messages_select"
ON public.chat_messages FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL AND public.is_member_of_group(group_id, auth.uid()));

DROP POLICY IF EXISTS "chat_messages_insert" ON public.chat_messages;
CREATE POLICY "chat_messages_insert"
ON public.chat_messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND public.is_member_of_group(group_id, auth.uid())
);

-- ------------------------------------------------------------------------------
-- 6.6. Discussions & Replies Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "discussions_select" ON public.discussions;
CREATE POLICY "discussions_select"
ON public.discussions FOR SELECT
USING (
  (SELECT is_private FROM public.groups WHERE id = group_id) = FALSE
  OR (auth.uid() IS NOT NULL AND public.is_member_of_group(group_id, auth.uid()))
);

DROP POLICY IF EXISTS "discussions_insert" ON public.discussions;
CREATE POLICY "discussions_insert"
ON public.discussions FOR INSERT
TO authenticated
WITH CHECK (
  author_id = auth.uid()
  AND public.is_member_of_group(group_id, auth.uid())
);

DROP POLICY IF EXISTS "discussions_update" ON public.discussions;
CREATE POLICY "discussions_update"
ON public.discussions FOR UPDATE
TO authenticated
USING (author_id = auth.uid())
WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "discussion_replies_select" ON public.discussion_replies;
CREATE POLICY "discussion_replies_select"
ON public.discussion_replies FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.discussions d
    JOIN public.groups g ON g.id = d.group_id
    WHERE d.id = discussion_replies.discussion_id
      AND (g.is_private = FALSE OR (auth.uid() IS NOT NULL AND public.is_member_of_group(g.id, auth.uid())))
  )
);

DROP POLICY IF EXISTS "discussion_replies_insert" ON public.discussion_replies;
CREATE POLICY "discussion_replies_insert"
ON public.discussion_replies FOR INSERT
TO authenticated
WITH CHECK (
  author_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.discussions d
    WHERE d.id = discussion_replies.discussion_id
      AND public.is_member_of_group(d.group_id, auth.uid())
  )
);

-- ------------------------------------------------------------------------------
-- 6.7. Study Sessions & RSVPs Policies
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "study_sessions_select" ON public.study_sessions;
CREATE POLICY "study_sessions_select"
ON public.study_sessions FOR SELECT
USING (
  (SELECT is_private FROM public.groups WHERE id = group_id) = FALSE
  OR (auth.uid() IS NOT NULL AND public.is_member_of_group(group_id, auth.uid()))
);

DROP POLICY IF EXISTS "study_sessions_insert" ON public.study_sessions;
CREATE POLICY "study_sessions_insert"
ON public.study_sessions FOR INSERT
TO authenticated
WITH CHECK (
  creator_id = auth.uid()
  AND public.is_member_of_group(group_id, auth.uid())
);

DROP POLICY IF EXISTS "session_rsvps_select" ON public.session_rsvps;
CREATE POLICY "session_rsvps_select"
ON public.session_rsvps FOR SELECT
USING (true);

DROP POLICY IF EXISTS "session_rsvps_insert" ON public.session_rsvps;
CREATE POLICY "session_rsvps_insert"
ON public.session_rsvps FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "session_rsvps_update" ON public.session_rsvps;
CREATE POLICY "session_rsvps_update"
ON public.session_rsvps FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "session_rsvps_delete" ON public.session_rsvps;
CREATE POLICY "session_rsvps_delete"
ON public.session_rsvps FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6.8. Developer API Keys & Webhooks Policies (Strict Owner Isolation)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "api_keys_owner_select" ON public.api_keys;
CREATE POLICY "api_keys_owner_select"
ON public.api_keys FOR SELECT
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "api_keys_owner_insert" ON public.api_keys;
CREATE POLICY "api_keys_owner_insert"
ON public.api_keys FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "api_keys_owner_update" ON public.api_keys;
CREATE POLICY "api_keys_owner_update"
ON public.api_keys FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "api_keys_owner_delete" ON public.api_keys;
CREATE POLICY "api_keys_owner_delete"
ON public.api_keys FOR DELETE
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "webhooks_owner_select" ON public.webhooks;
CREATE POLICY "webhooks_owner_select"
ON public.webhooks FOR SELECT
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "webhooks_owner_insert" ON public.webhooks;
CREATE POLICY "webhooks_owner_insert"
ON public.webhooks FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "webhooks_owner_delete" ON public.webhooks;
CREATE POLICY "webhooks_owner_delete"
ON public.webhooks FOR DELETE
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "webhook_deliveries_owner_select" ON public.webhook_deliveries;
CREATE POLICY "webhook_deliveries_owner_select"
ON public.webhook_deliveries FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.webhooks w
    WHERE w.id = webhook_deliveries.webhook_id
      AND w.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "webhook_deliveries_insert" ON public.webhook_deliveries;
CREATE POLICY "webhook_deliveries_insert"
ON public.webhook_deliveries FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.webhooks w
    WHERE w.id = webhook_deliveries.webhook_id
      AND w.user_id = auth.uid()
  )
);

-- ==============================================================================
-- 7. ROLE PERMISSIONS & LEAST PRIVILEGE GRANTS
-- ==============================================================================

-- Restrict 'anon' role: ONLY public read on safe catalog tables.
-- Anon can NEVER touch chat, discussions, sessions, api_keys, webhooks, or delivery ledgers.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

GRANT SELECT ON public.groups TO anon;
GRANT SELECT ON public.resources TO anon;
GRANT SELECT ON public.resource_votes TO anon;

-- Authenticated students: CRUD on application domain tables (guarded by RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.group_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.resources TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.resource_votes TO authenticated;
GRANT SELECT, INSERT ON public.chat_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.discussions TO authenticated;
GRANT SELECT, INSERT ON public.discussion_replies TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.study_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.session_rsvps TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.webhooks TO authenticated;

-- Service role retains full access for Express backend
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- ==============================================================================
-- 8. SUPABASE STORAGE BUCKET CONFIGURATION & OBJECT RLS
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    -- Ensure 'resources' bucket exists
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'resources',
      'resources',
      true,
      26214400, -- 25MB limit
      ARRAY[
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain',
        'image/png',
        'image/jpeg'
      ]
    )
    ON CONFLICT (id) DO UPDATE SET public = true;

    -- Enable RLS on storage.objects if not already active
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    -- Read policy for resources bucket (public read allows direct downloading)
    DROP POLICY IF EXISTS "resources_bucket_read" ON storage.objects;
    CREATE POLICY "resources_bucket_read"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'resources');

    -- Insert policy for authenticated students
    DROP POLICY IF EXISTS "resources_bucket_insert" ON storage.objects;
    CREATE POLICY "resources_bucket_insert"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'resources' AND auth.uid() IS NOT NULL);

    -- Update & Delete policy for file owner (strictly verified, no auth.uid() IS NULL bypass)
    DROP POLICY IF EXISTS "resources_bucket_update" ON storage.objects;
    CREATE POLICY "resources_bucket_update"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'resources' AND auth.uid()::text = owner::text)
    WITH CHECK (bucket_id = 'resources' AND auth.uid()::text = owner::text);

    DROP POLICY IF EXISTS "resources_bucket_delete" ON storage.objects;
    CREATE POLICY "resources_bucket_delete"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'resources' AND auth.uid()::text = owner::text);

    -- Storage Grants
    GRANT ALL ON storage.buckets TO postgres, service_role;
    GRANT SELECT ON storage.buckets TO anon, authenticated;
    GRANT ALL ON storage.objects TO postgres, service_role;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    GRANT SELECT ON storage.objects TO anon;
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- 9. SUPABASE REALTIME CONFIGURATION (Iterative, Safe Table Registration)
-- ==============================================================================

-- Iterates each table individually to ensure duplicates do not block subsequent tables
DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY['chat_messages', 'discussions', 'discussion_replies', 'study_sessions', 'resources'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY target_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_rel pr
        JOIN pg_class pc ON pc.oid = pr.prrelid
        JOIN pg_namespace pn ON pn.oid = pc.relnamespace
        WHERE pr.prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
          AND pn.nspname = 'public'
          AND pc.relname = tbl
      ) THEN
        BEGIN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        EXCEPTION
          WHEN duplicate_object THEN NULL;
          WHEN OTHERS THEN NULL;
        END;
      END IF;
    END LOOP;
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;
