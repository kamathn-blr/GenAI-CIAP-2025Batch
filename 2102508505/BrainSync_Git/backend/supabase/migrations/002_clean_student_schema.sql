-- ==============================================================================
-- BrainSync Database Migration: 002_clean_student_schema.sql
-- Description: Clean, production-ready Supabase PostgreSQL schema tailored
--              strictly to the current student-only BrainSync application.
-- Scope: Exactly 13 tables matching all active controllers, services, and routes.
-- Zero admin roles, zero mock tables, zero Pomodoro/audit dependencies.
-- Target: Supabase PostgreSQL (PostgreSQL 14+)
-- ==============================================================================

-- Enable UUID extension if not already active
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. CLEANUP PREVIOUS OBSOLETE OBJECTS (Safe & Idempotent)
-- ==============================================================================

-- Drop legacy triggers that belonged to old excluded features
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;
DROP TRIGGER IF EXISTS trg_on_group_created ON public.groups;
DROP TRIGGER IF EXISTS trg_protect_group_member_role ON public.group_members;

-- Drop legacy functions that referenced admin roles or pomodoro tables
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.protect_profile_privileges();
DROP FUNCTION IF EXISTS public.handle_new_group();
DROP FUNCTION IF EXISTS public.protect_group_member_role();
DROP FUNCTION IF EXISTS public.is_platform_admin(UUID);

-- Drop obsolete tables if they exist from prior prototypes
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.group_pomodoro_state CASCADE;
DROP TABLE IF EXISTS public.group_join_requests CASCADE;
DROP TABLE IF EXISTS public.group_invitations CASCADE;

-- ==============================================================================
-- 2. CORE TABLE DEFINITIONS (All 13 Active Domain Tables)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table 1: Profiles (Student Academic Accounts)
-- Matches: backend/src/controllers/authController.js
-- Supports custom bcrypt authentication with passwordHash and optional Supabase Auth ID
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

-- Trigger to keep passwordHash and password_hash in sync regardless of casing
CREATE OR REPLACE FUNCTION public.sync_profile_password_hash()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."passwordHash" IS NOT NULL AND NEW.password_hash IS NULL THEN
    NEW.password_hash := NEW."passwordHash";
  ELSIF NEW.password_hash IS NOT NULL AND NEW."passwordHash" IS NULL THEN
    NEW."passwordHash" := NEW.password_hash;
  END IF;
  RETURN NEW;
END;

$$;

DROP TRIGGER IF EXISTS trg_sync_profile_password_hash ON public.profiles;
CREATE TRIGGER trg_sync_profile_password_hash
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_password_hash();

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

-- ------------------------------------------------------------------------------
-- Table 3: Group Members (Circle Memberships & Creator Ownership)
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

-- Safe foreign key from discussions.accepted_reply_id -> discussion_replies.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_discussions_accepted_reply'
  ) THEN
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

-- Sync status_code and response_status in webhook_deliveries
CREATE OR REPLACE FUNCTION public.sync_webhook_status_code()
RETURNS TRIGGER
LANGUAGE plpgsql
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
-- 4. DATABASE TRIGGERS & CONSISTENCY HELPERS
-- ==============================================================================

-- 4.1. Updated_At Timestamp Helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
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

-- 4.2. Atomic Resource Upvotes Counter Synchronization
CREATE OR REPLACE FUNCTION public.sync_resource_upvotes()
RETURNS TRIGGER
LANGUAGE plpgsql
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

-- 4.3. Atomic Download Counter RPC Helper
CREATE OR REPLACE FUNCTION public.increment_resource_downloads(target_resource_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.resources
  SET download_count = download_count + 1
  WHERE id = target_resource_id;
END;
$$;

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) & ACCESS CONTROL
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

-- Helper function to check group membership cleanly
CREATE OR REPLACE FUNCTION public.is_member_of_group(lookup_group_id UUID, lookup_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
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

-- 5.1. Profiles Policies
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "profiles_insert_all" ON public.profiles;
CREATE POLICY "profiles_insert_all" ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (id = auth.uid() OR auth.uid() IS NULL);

-- 5.2. Groups Policies
DROP POLICY IF EXISTS "groups_select_accessible" ON public.groups;
CREATE POLICY "groups_select_accessible" ON public.groups FOR SELECT USING (
  is_private = FALSE
  OR auth.uid() IS NULL
  OR creator_id = auth.uid()
  OR public.is_member_of_group(id, auth.uid())
);

DROP POLICY IF EXISTS "groups_insert" ON public.groups;
CREATE POLICY "groups_insert" ON public.groups FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "groups_update" ON public.groups;
CREATE POLICY "groups_update" ON public.groups FOR UPDATE USING (creator_id = auth.uid() OR auth.uid() IS NULL);

-- 5.3. Group Members Policies
DROP POLICY IF EXISTS "group_members_select" ON public.group_members;
CREATE POLICY "group_members_select" ON public.group_members FOR SELECT USING (true);

DROP POLICY IF EXISTS "group_members_insert" ON public.group_members;
CREATE POLICY "group_members_insert" ON public.group_members FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "group_members_delete" ON public.group_members;
CREATE POLICY "group_members_delete" ON public.group_members FOR DELETE USING (user_id = auth.uid() OR auth.uid() IS NULL);

-- 5.4. Resources & Votes Policies
DROP POLICY IF EXISTS "resources_select" ON public.resources;
CREATE POLICY "resources_select" ON public.resources FOR SELECT USING (true);

DROP POLICY IF EXISTS "resources_insert" ON public.resources;
CREATE POLICY "resources_insert" ON public.resources FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "resources_update" ON public.resources;
CREATE POLICY "resources_update" ON public.resources FOR UPDATE USING (true);

DROP POLICY IF EXISTS "resource_votes_all" ON public.resource_votes;
CREATE POLICY "resource_votes_all" ON public.resource_votes FOR ALL USING (true);

-- 5.5. Chat Messages Policies
DROP POLICY IF EXISTS "chat_messages_select" ON public.chat_messages;
CREATE POLICY "chat_messages_select" ON public.chat_messages FOR SELECT USING (true);

DROP POLICY IF EXISTS "chat_messages_insert" ON public.chat_messages;
CREATE POLICY "chat_messages_insert" ON public.chat_messages FOR INSERT WITH CHECK (true);

-- 5.6. Discussions & Replies Policies
DROP POLICY IF EXISTS "discussions_select" ON public.discussions;
CREATE POLICY "discussions_select" ON public.discussions FOR SELECT USING (true);

DROP POLICY IF EXISTS "discussions_insert" ON public.discussions;
CREATE POLICY "discussions_insert" ON public.discussions FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "discussions_update" ON public.discussions;
CREATE POLICY "discussions_update" ON public.discussions FOR UPDATE USING (true);

DROP POLICY IF EXISTS "discussion_replies_select" ON public.discussion_replies;
CREATE POLICY "discussion_replies_select" ON public.discussion_replies FOR SELECT USING (true);

DROP POLICY IF EXISTS "discussion_replies_insert" ON public.discussion_replies;
CREATE POLICY "discussion_replies_insert" ON public.discussion_replies FOR INSERT WITH CHECK (true);

-- 5.7. Study Sessions & RSVPs Policies
DROP POLICY IF EXISTS "study_sessions_all" ON public.study_sessions;
CREATE POLICY "study_sessions_all" ON public.study_sessions FOR ALL USING (true);

DROP POLICY IF EXISTS "session_rsvps_all" ON public.session_rsvps;
CREATE POLICY "session_rsvps_all" ON public.session_rsvps FOR ALL USING (true);

-- 5.8. API Keys & Webhooks Policies
DROP POLICY IF EXISTS "api_keys_all" ON public.api_keys;
CREATE POLICY "api_keys_all" ON public.api_keys FOR ALL USING (user_id = auth.uid() OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "webhooks_all" ON public.webhooks;
CREATE POLICY "webhooks_all" ON public.webhooks FOR ALL USING (user_id = auth.uid() OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "webhook_deliveries_all" ON public.webhook_deliveries;
CREATE POLICY "webhook_deliveries_all" ON public.webhook_deliveries FOR ALL USING (true);

-- ==============================================================================
-- 6. PERMISSIONS & ROLE GRANTS
-- ==============================================================================

GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO postgres, anon, authenticated, service_role;

-- ==============================================================================
-- 7. SUPABASE STORAGE BUCKET CONFIGURATION (Optional / Idempotent)
-- ==============================================================================

-- Create public 'resources' bucket if storage schema exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'resources',
      'resources',
      true,
      26214400, -- 25MB
      ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'image/png', 'image/jpeg']
    )
    ON CONFLICT (id) DO UPDATE SET public = true;
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- 8. SUPABASE REALTIME CONFIGURATION (Idempotent Publication)
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.discussions;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.discussion_replies;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.study_sessions;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.resources;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;
