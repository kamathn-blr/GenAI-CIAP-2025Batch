-- ====================================================================
-- College Maintenance Complaint and Tracking System
-- Production Supabase PostgreSQL Schema, Triggers, Indexes, RLS & Storage
-- ====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. ENUMS
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('student', 'staff', 'admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE complaint_category AS ENUM (
        'electrical',
        'plumbing',
        'furniture',
        'cleaning',
        'internet',
        'classroom_equipment',
        'other'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE complaint_priority AS ENUM ('low', 'medium', 'high', 'critical');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE complaint_status AS ENUM (
        'pending',
        'assigned',
        'in_progress',
        'resolved',
        'closed'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. SEQUENCES
CREATE SEQUENCE IF NOT EXISTS complaint_ticket_seq START WITH 101;

-- 4. TABLES

-- Table 1: profiles (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'student',
    department TEXT DEFAULT 'General',
    phone TEXT,
    student_id TEXT,
    employee_id TEXT,
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_unique_student_usn
    ON public.profiles (UPPER(student_id))
    WHERE student_id IS NOT NULL;

-- Strict Allowlist Table: allowed_students (Authoritative USN roster)
CREATE TABLE IF NOT EXISTS public.allowed_students (
    usn TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    branch TEXT NOT NULL DEFAULT 'IST-2025',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 2: complaints
CREATE TABLE IF NOT EXISTS public.complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number TEXT NOT NULL UNIQUE,
    student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    student_name TEXT,
    student_email TEXT,
    student_phone TEXT,
    department TEXT,
    external_source TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category complaint_category NOT NULL DEFAULT 'other',
    priority complaint_priority NOT NULL DEFAULT 'medium',
    status complaint_status NOT NULL DEFAULT 'pending',
    building TEXT NOT NULL,
    block TEXT NOT NULL DEFAULT 'Block A',
    floor TEXT NOT NULL DEFAULT 'Ground Floor',
    room_number TEXT NOT NULL,
    image_urls TEXT[] DEFAULT '{}',
    ai_suggested_category TEXT,
    ai_suggested_priority TEXT,
    ai_summary TEXT,
    ai_suggested_actions JSONB DEFAULT '[]'::jsonb,
    assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 3: complaint_assignments
CREATE TABLE IF NOT EXISTS public.complaint_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 4: complaint_updates (Audit timeline and diagnostic remarks)
CREATE TABLE IF NOT EXISTS public.complaint_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    previous_status complaint_status NOT NULL,
    new_status complaint_status NOT NULL,
    remarks TEXT NOT NULL,
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 5: notifications
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    complaint_id UUID REFERENCES public.complaints(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 6: api_keys (For external college systems & IoT - SHA-256 hashed)
CREATE TABLE IF NOT EXISTS public.api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    key_prefix TEXT NOT NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 7: webhook_subscriptions
CREATE TABLE IF NOT EXISTS public.webhook_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    url TEXT NOT NULL,
    secret TEXT NOT NULL,
    event_types TEXT[] NOT NULL DEFAULT '{"complaint.submitted", "complaint.assigned", "complaint.status_updated", "complaint.resolved"}',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 8: webhook_logs
CREATE TABLE IF NOT EXISTS public.webhook_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID NOT NULL REFERENCES public.webhook_subscriptions(id) ON DELETE CASCADE,
    target_url TEXT,
    event TEXT NOT NULL,
    payload JSONB NOT NULL,
    response_status INTEGER,
    response_body TEXT,
    error_message TEXT,
    duration_ms INTEGER,
    success BOOLEAN NOT NULL DEFAULT FALSE,
    dispatched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. INDEXES FOR PRODUCTION PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_complaints_student_id ON public.complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned_to ON public.complaints(assigned_to);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON public.complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaint_updates_complaint_id ON public.complaint_updates(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON public.api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_webhook_id ON public.webhook_logs(webhook_id, dispatched_at DESC);

-- 6. AUTOMATIC TRIGGERS
CREATE OR REPLACE FUNCTION public.set_complaint_ticket_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
        NEW.ticket_number := 'CMP-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(NEXTVAL('public.complaint_ticket_seq')::TEXT, 4, '0');
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_set_complaint_ticket_number ON public.complaints;
CREATE TRIGGER trigger_set_complaint_ticket_number
    BEFORE INSERT ON public.complaints
    FOR EACH ROW
    EXECUTE FUNCTION public.set_complaint_ticket_number();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_profiles_updated_at ON public.profiles;
CREATE TRIGGER trigger_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trigger_complaints_updated_at ON public.complaints;
CREATE TRIGGER trigger_complaints_updated_at
    BEFORE UPDATE ON public.complaints
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 7. AUTOMATIC AUTH PROFILE CREATION TRIGGER (STRICT ALLOWLIST ENFORCED)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT;
    v_usn TEXT;
    v_student RECORD;
BEGIN
    v_email := LOWER(TRIM(COALESCE(NEW.email, '')));

    -- 1. Authorized Administrator (Exclusive)
    IF v_email = 'ujwalm.guttedar@intellipaat.com' THEN
        INSERT INTO public.profiles (id, email, full_name, role, department, phone, employee_id, is_active)
        VALUES (
            NEW.id,
            v_email,
            COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'Ujwal M Guttedar'),
            'admin'::public.user_role,
            'Campus Administration',
            NULLIF(NEW.raw_user_meta_data->>'phone', ''),
            'ADM-UJW-01',
            TRUE
        )
        ON CONFLICT (id) DO UPDATE SET
            role = 'admin'::public.user_role,
            full_name = EXCLUDED.full_name,
            department = EXCLUDED.department,
            updated_at = NOW();
        RETURN NEW;
    END IF;

    -- 2. Authorized Maintenance Staff (Exclusive)
    IF v_email = 'navaneeth.kamath@intellipaat.com' THEN
        INSERT INTO public.profiles (id, email, full_name, role, department, phone, employee_id, is_active)
        VALUES (
            NEW.id,
            v_email,
            COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'Navaneeth Kamath'),
            'staff'::public.user_role,
            'Maintenance & Operations',
            NULLIF(NEW.raw_user_meta_data->>'phone', ''),
            'EMP-NAV-01',
            TRUE
        )
        ON CONFLICT (id) DO UPDATE SET
            role = 'staff'::public.user_role,
            full_name = EXCLUDED.full_name,
            department = EXCLUDED.department,
            updated_at = NOW();
        RETURN NEW;
    END IF;

    -- 3. Authorized Students (Must match active USN in public.allowed_students)
    v_usn := UPPER(TRIM(COALESCE(NEW.raw_user_meta_data->>'student_id', '')));
    IF v_usn = '' THEN
        RAISE EXCEPTION 'Unauthorized: Only allowlisted IST-2025 USNs or authorized staff/admin emails may register.';
    END IF;

    SELECT usn, full_name, branch
    INTO v_student
    FROM public.allowed_students
    WHERE UPPER(usn) = v_usn AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unauthorized: USN % is not permitted to access CampusFix.', v_usn;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE UPPER(student_id) = v_student.usn AND id <> NEW.id
    ) THEN
        RAISE EXCEPTION 'USN % is already linked to an existing registered account.', v_student.usn;
    END IF;

    INSERT INTO public.profiles (id, email, full_name, role, department, phone, student_id, is_active)
    VALUES (
        NEW.id,
        v_email,
        v_student.full_name,
        'student'::public.user_role,
        v_student.branch,
        NULLIF(NEW.raw_user_meta_data->>'phone', ''),
        v_student.usn,
        TRUE
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = v_student.full_name,
        department = v_student.branch,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
        updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 8. HELPER FUNCTIONS FOR ROW LEVEL SECURITY (RLS)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'::public.user_role
          AND LOWER(email) = 'ujwalm.guttedar@intellipaat.com'
          AND is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND is_active = TRUE
          AND (
              (role = 'admin'::public.user_role AND LOWER(email) = 'ujwalm.guttedar@intellipaat.com')
              OR (role = 'staff'::public.user_role AND LOWER(email) = 'navaneeth.kamath@intellipaat.com')
          )
    );
$$;

-- 9. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allowed_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;

-- 10. RLS POLICIES

-- === ALLOWED STUDENTS POLICIES ===
DROP POLICY IF EXISTS "Admin manages allowed students" ON public.allowed_students;
CREATE POLICY "Admin manages allowed students"
    ON public.allowed_students FOR ALL
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Student can verify own USN record" ON public.allowed_students;
CREATE POLICY "Student can verify own USN record"
    ON public.allowed_students FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND UPPER(p.student_id) = UPPER(allowed_students.usn)
        )
    );

-- === PROFILES POLICIES ===
DROP POLICY IF EXISTS "Profiles are readable by authenticated users" ON public.profiles;
CREATE POLICY "Profiles are readable by authenticated users"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (
        id = auth.uid()
        OR role IN ('staff'::public.user_role, 'admin'::public.user_role)
        OR public.is_admin()
        OR (
            public.current_user_role() = 'staff'::public.user_role
            AND EXISTS (
                SELECT 1 FROM public.complaints c
                WHERE c.student_id = profiles.id AND c.assigned_to = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            id = auth.uid()
            AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
            AND student_id IS NOT DISTINCT FROM (SELECT p.student_id FROM public.profiles p WHERE p.id = auth.uid())
            AND full_name = (SELECT p.full_name FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- === COMPLAINTS POLICIES ===
DROP POLICY IF EXISTS "Role-based complaint read policy" ON public.complaints;
CREATE POLICY "Role-based complaint read policy"
    ON public.complaints FOR SELECT
    TO authenticated
    USING (
        student_id = auth.uid()
        OR assigned_to = auth.uid()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "Students can create complaints" ON public.complaints;
CREATE POLICY "Students can create complaints"
    ON public.complaints FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            student_id = auth.uid()
            AND EXISTS (
                SELECT 1 FROM public.profiles p
                JOIN public.allowed_students a ON UPPER(a.usn) = UPPER(p.student_id)
                WHERE p.id = auth.uid()
                  AND p.is_active = TRUE
                  AND a.is_active = TRUE
            )
        )
    );

DROP POLICY IF EXISTS "Staff and Admin can update complaints" ON public.complaints;
CREATE POLICY "Staff and Admin can update complaints"
    ON public.complaints FOR UPDATE
    TO authenticated
    USING (
        assigned_to = auth.uid()
        OR student_id = auth.uid()
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "Only admin can delete complaints" ON public.complaints;
CREATE POLICY "Only admin can delete complaints"
    ON public.complaints FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- === COMPLAINT ASSIGNMENTS POLICIES ===
DROP POLICY IF EXISTS "Staff and admin can view assignments" ON public.complaint_assignments;
CREATE POLICY "Staff and admin can view assignments"
    ON public.complaint_assignments FOR SELECT
    TO authenticated
    USING (staff_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Only admin can assign complaints" ON public.complaint_assignments;
CREATE POLICY "Only admin can assign complaints"
    ON public.complaint_assignments FOR ALL
    TO authenticated
    USING (public.is_admin());

-- === COMPLAINT UPDATES POLICIES ===
DROP POLICY IF EXISTS "Complaint updates read policy" ON public.complaint_updates;
CREATE POLICY "Complaint updates read policy"
    ON public.complaint_updates FOR SELECT
    TO authenticated
    USING (
        (NOT is_internal AND EXISTS (
            SELECT 1 FROM public.complaints c
            WHERE c.id = complaint_updates.complaint_id AND c.student_id = auth.uid()
        ))
        OR EXISTS (
            SELECT 1 FROM public.complaints c
            WHERE c.id = complaint_updates.complaint_id AND c.assigned_to = auth.uid()
        )
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "Staff and Admin can insert updates" ON public.complaint_updates;
CREATE POLICY "Staff and Admin can insert updates"
    ON public.complaint_updates FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.complaints c
            WHERE c.id = complaint_updates.complaint_id
            AND (c.student_id = auth.uid() OR c.assigned_to = auth.uid())
        )
    );

-- === NOTIFICATIONS POLICIES ===
DROP POLICY IF EXISTS "Users can view and manage their own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications"
    ON public.notifications FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
CREATE POLICY "Authenticated users can insert notifications"
    ON public.notifications FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications"
    ON public.notifications FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
CREATE POLICY "Users can delete their own notifications"
    ON public.notifications FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

-- === API KEYS & WEBHOOKS POLICIES (Admin Only) ===
DROP POLICY IF EXISTS "Admin full control on api_keys" ON public.api_keys;
CREATE POLICY "Admin full control on api_keys"
    ON public.api_keys FOR ALL
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admin full control on webhooks" ON public.webhook_subscriptions;
CREATE POLICY "Admin full control on webhooks"
    ON public.webhook_subscriptions FOR ALL
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admin full control on webhook_logs" ON public.webhook_logs;
CREATE POLICY "Admin full control on webhook_logs"
    ON public.webhook_logs FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 11. STORAGE BUCKET CONFIGURATION (Complaint Images)
INSERT INTO storage.buckets (id, name, public)
VALUES ('complaint-images', 'complaint-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Storage RLS
DROP POLICY IF EXISTS "Public can view complaint images" ON storage.objects;
CREATE POLICY "Public can view complaint images"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'complaint-images');

DROP POLICY IF EXISTS "Authenticated users can upload complaint images" ON storage.objects;
CREATE POLICY "Authenticated users can upload complaint images"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'complaint-images');

-- 12. ROLE GRANTS & POSTGREST SCHEMA RELOAD
-- Ensure Supabase API roles have schema/table/sequence/routine grants (RLS still enforces row access for anon/authenticated)
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO postgres, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO postgres, anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
