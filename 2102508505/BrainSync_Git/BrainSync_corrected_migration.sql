-- BrainSync: corrected fresh-project Supabase schema
-- Generated from the supplied BrainSync backend source.
-- IMPORTANT:
--   1. This is for a NEW / EMPTY Supabase project's public schema.
--   2. Do not run the older 001_initial_schema.sql or 002_clean_student_schema.sql.
--   3. The BrainSync Express backend must use SUPABASE_SERVICE_ROLE_KEY server-side.
--   4. The frontend must call the Express API, not access these tables directly.
--   5. Creates a private Supabase Storage bucket for learning resources.
--   6. No auth.uid() policies are used: BrainSync authenticates with its own JWT.
--
-- Private file storage. Only the trusted Express service-role client can access this bucket.
-- The bucket is private; the application serves downloads through its authenticated API.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('brainsync-resources', 'brainsync-resources', FALSE, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 26214400;

-- Security model:
--   - RLS is enabled on every application table.
--   - anon and authenticated receive no direct table access.
--   - service_role receives table access and bypasses RLS as intended for the
--     trusted Express backend. Never expose the service-role key in the frontend.
--
-- Run this file once, in Supabase SQL Editor, only after reviewing it.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Student profiles
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    "passwordHash" VARCHAR(255),
    full_name VARCHAR(150) NOT NULL,
    avatar_url TEXT,
    college VARCHAR(200) NOT NULL DEFAULT 'University Student',
    branch VARCHAR(100) NOT NULL DEFAULT 'Engineering',
    semester SMALLINT NOT NULL DEFAULT 1 CHECK (semester BETWEEN 1 AND 12),
    bio TEXT NOT NULL DEFAULT 'BrainSync Student Member',
    role VARCHAR(20) NOT NULL DEFAULT 'student' CHECK (role = 'student'),
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Study groups / circles
CREATE TABLE public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    subject VARCHAR(100) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_private BOOLEAN NOT NULL DEFAULT FALSE,
    invite_code VARCHAR(16) NOT NULL UNIQUE,
    creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Group memberships
CREATE TABLE public.group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_group_member UNIQUE (group_id, user_id)
);

-- 4. Learning resources (file bytes are stored in private Supabase Storage)
CREATE TABLE public.resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    subject VARCHAR(100) NOT NULL,
    semester SMALLINT NOT NULL DEFAULT 1 CHECK (semester BETWEEN 1 AND 12),
    resource_type VARCHAR(50) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
    file_mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    file_url TEXT,
    storage_path TEXT,
    uploader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0),
    upvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (upvotes_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Resource votes
CREATE TABLE public.resource_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    vote_type SMALLINT NOT NULL DEFAULT 1 CHECK (vote_type IN (1, -1)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_resource_user_vote UNIQUE (resource_id, user_id)
);

-- 6. Group chat messages
CREATE TABLE public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    message TEXT NOT NULL,
    attachment_url TEXT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Group discussions / questions
CREATE TABLE public.discussions (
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

-- 8. Discussion replies
CREATE TABLE public.discussion_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    discussion_id UUID NOT NULL REFERENCES public.discussions(id) ON DELETE CASCADE,
    author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.discussions
    ADD CONSTRAINT fk_discussions_accepted_reply
    FOREIGN KEY (accepted_reply_id)
    REFERENCES public.discussion_replies(id)
    ON DELETE SET NULL;

-- 9. Scheduled study sessions
CREATE TABLE public.study_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    creator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    scheduled_start TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
    meeting_link TEXT NOT NULL DEFAULT 'https://meet.google.com/new',
    status VARCHAR(20) NOT NULL DEFAULT 'upcoming'
        CHECK (status IN ('upcoming', 'live', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Session RSVPs
CREATE TABLE public.session_rsvps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.study_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'going' CHECK (status IN ('going', 'interested')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_session_user_rsvp UNIQUE (session_id, user_id)
);

-- 11. Developer API keys (only hashes are stored)
CREATE TABLE public.api_keys (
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

-- 12. Webhook subscriptions
CREATE TABLE public.webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    description VARCHAR(255),
    secret VARCHAR(128) NOT NULL,
    events TEXT[] NOT NULL DEFAULT ARRAY['*'],
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Webhook delivery records
CREATE TABLE public.webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID NOT NULL REFERENCES public.webhooks(id) ON DELETE CASCADE,
    event VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status_code SMALLINT,
    attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt > 0),
    success BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes used by the current backend's filters and ordering.
CREATE INDEX idx_groups_subject ON public.groups(subject);
CREATE INDEX idx_groups_creator ON public.groups(creator_id);
CREATE INDEX idx_groups_is_private ON public.groups(is_private);
CREATE INDEX idx_group_members_user ON public.group_members(user_id);
CREATE INDEX idx_group_members_group ON public.group_members(group_id);
CREATE INDEX idx_resources_group ON public.resources(group_id);
CREATE INDEX idx_resources_uploader ON public.resources(uploader_id);
CREATE INDEX idx_resources_subject ON public.resources(subject);
CREATE INDEX idx_resources_semester ON public.resources(semester);
CREATE INDEX idx_resources_upvotes ON public.resources(upvotes_count DESC);
CREATE INDEX idx_resource_votes_user ON public.resource_votes(user_id);
CREATE INDEX idx_chat_messages_group ON public.chat_messages(group_id, created_at ASC);
CREATE INDEX idx_discussions_group ON public.discussions(group_id, created_at DESC);
CREATE INDEX idx_discussion_replies_parent ON public.discussion_replies(discussion_id, created_at ASC);
CREATE INDEX idx_study_sessions_group ON public.study_sessions(group_id, scheduled_start);
CREATE INDEX idx_session_rsvps_session ON public.session_rsvps(session_id);
CREATE INDEX idx_session_rsvps_user ON public.session_rsvps(user_id);
CREATE INDEX idx_api_keys_user ON public.api_keys(user_id);
CREATE INDEX idx_webhooks_user ON public.webhooks(user_id);
CREATE INDEX idx_webhook_deliveries_hook ON public.webhook_deliveries(webhook_id, created_at DESC);

-- RLS + deny direct PostgREST access to browser-facing roles.
-- The Express backend connects with the service-role key, which bypasses RLS.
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

REVOKE ALL ON TABLE
    public.profiles, public.groups, public.group_members, public.resources,
    public.resource_votes, public.chat_messages, public.discussions,
    public.discussion_replies, public.study_sessions, public.session_rsvps,
    public.api_keys, public.webhooks, public.webhook_deliveries
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE
    public.profiles, public.groups, public.group_members, public.resources,
    public.resource_votes, public.chat_messages, public.discussions,
    public.discussion_replies, public.study_sessions, public.session_rsvps,
    public.api_keys, public.webhooks, public.webhook_deliveries
TO service_role;

COMMIT;

-- Post-run verification (run separately only after the migration succeeds):
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
-- ORDER BY table_name;
-- Expected application tables: 13.
