-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0001: Enums & 22 Core Tables
-- Strict separation of Reporter Identity, Case Data, and Private Counseling.
-- Note: gen_random_uuid() is built-in in PostgreSQL 13+ (Supabase PG 15+).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PostgreSQL Enum Types
-- ----------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM (
  'student',
  'counselor',
  'admin',
  'management'
);

CREATE TYPE public.report_status AS ENUM (
  'submitted',
  'reviewing',
  'accepted',
  'in_progress',
  'follow_up',
  'resolved',
  'closed',
  'rejected'
);

CREATE TYPE public.urgency_level AS ENUM (
  'low',
  'medium',
  'high',
  'critical'
);

CREATE TYPE public.party_role AS ENUM (
  'victim',
  'witness',
  'perpetrator',
  'other'
);

CREATE TYPE public.scan_status AS ENUM (
  'pending',
  'scanning',
  'clean',
  'infected',
  'scan_failed'
);

CREATE TYPE public.message_sender_type AS ENUM (
  'student',
  'anonymous_reporter',
  'counselor',
  'system'
);

CREATE TYPE public.counseling_mode AS ENUM (
  'in_person',
  'online'
);

CREATE TYPE public.session_status AS ENUM (
  'requested',
  'scheduled',
  'rescheduled',
  'completed',
  'cancelled',
  'no_show'
);

CREATE TYPE public.notification_event_type AS ENUM (
  'new_report',
  'critical_report',
  'new_student_message',
  'counseling_scheduled',
  'follow_up_due'
);

CREATE TYPE public.outbox_status AS ENUM (
  'pending',
  'processing',
  'sent',
  'failed',
  'dead_letter'
);

-- ----------------------------------------------------------------------------
-- 2. Master Identity & School Directory Tables
-- ----------------------------------------------------------------------------

-- 1. profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 150),
  phone_e164 TEXT NULL CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  avatar_url TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role_active ON public.profiles (role, is_active);

-- 2. classes
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (char_length(trim(code)) BETWEEN 2 AND 32),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  grade_level SMALLINT NOT NULL CHECK (grade_level BETWEEN 1 AND 12),
  academic_year TEXT NOT NULL CHECK (academic_year ~ '^[0-9]{4}/[0-9]{4}$'),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_classes_active_grade ON public.classes (is_active, grade_level);

-- 3. students
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NULL UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  nisn TEXT NOT NULL UNIQUE CHECK (char_length(trim(nisn)) BETWEEN 6 AND 20),
  guardian_phone_encrypted TEXT NULL,
  encryption_key_id TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_students_class_active ON public.students (class_id, is_active);
CREATE INDEX idx_students_profile ON public.students (profile_id);

-- 4. teachers
CREATE TABLE public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  nip TEXT NULL UNIQUE CHECK (nip IS NULL OR char_length(trim(nip)) BETWEEN 6 AND 30),
  specialization TEXT NULL,
  whatsapp_phone_e164 TEXT NULL CHECK (
    whatsapp_phone_e164 IS NULL OR whatsapp_phone_e164 ~ '^\+[1-9][0-9]{7,14}$'
  ),
  is_counselor BOOLEAN NOT NULL DEFAULT false,
  is_on_duty BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_teachers_counselor_duty
  ON public.teachers (is_counselor, is_on_duty, is_active);

-- 5. categories
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  description TEXT NOT NULL,
  default_urgency public.urgency_level NOT NULL DEFAULT 'medium',
  display_order SMALLINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_categories_active_order ON public.categories (is_active, display_order);

-- ----------------------------------------------------------------------------
-- 3. Case & Separated Reporter Identity Tables
-- ----------------------------------------------------------------------------

-- 6. reports (intentionally contains NO student_id or reporter profile_id)
CREATE TABLE public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_number TEXT NOT NULL UNIQUE CHECK (
    report_number ~ '^RNK-[0-9]{6}-[A-HJ-NP-Z2-9]{6}$'
  ),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  reported_class_id UUID NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL,
  status public.report_status NOT NULL DEFAULT 'submitted',
  urgency public.urgency_level NOT NULL DEFAULT 'medium',
  is_emergency BOOLEAN NOT NULL DEFAULT false,
  title_encrypted TEXT NOT NULL,
  chronology_encrypted TEXT NOT NULL,
  location_encrypted TEXT NOT NULL,
  resolution_summary_encrypted TEXT NULL,
  encryption_key_id TEXT NOT NULL,
  incident_at TIMESTAMPTZ NOT NULL,
  first_responded_at TIMESTAMPTZ NULL,
  follow_up_due_at TIMESTAMPTZ NULL,
  resolved_at TIMESTAMPTZ NULL,
  closed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_emergency_is_critical CHECK (NOT is_emergency OR urgency = 'critical')
);

CREATE INDEX idx_reports_status_urgency_created
  ON public.reports (status, urgency, created_at DESC);
CREATE INDEX idx_reports_category_created
  ON public.reports (category_id, created_at DESC);
CREATE INDEX idx_reports_class_created
  ON public.reports (reported_class_id, created_at DESC);

-- 7. report_identities (populated ONLY when reports.is_anonymous = false)
CREATE TABLE public.report_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL UNIQUE REFERENCES public.reports(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reporter_contact_encrypted TEXT NULL,
  encryption_key_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_report_identities_profile ON public.report_identities (profile_id);
CREATE INDEX idx_report_identities_student ON public.report_identities (student_id);

-- 8. report_parties
CREATE TABLE public.report_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  party_role public.party_role NOT NULL,
  name_encrypted TEXT NOT NULL,
  class_or_relation_encrypted TEXT NULL,
  notes_encrypted TEXT NULL,
  encryption_key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_report_parties_report ON public.report_parties (report_id);

-- 9. report_attachments
CREATE TABLE public.report_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  uploaded_by_profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'report-evidence' CHECK (storage_bucket = 'report-evidence'),
  storage_object_path TEXT NOT NULL UNIQUE,
  original_filename_encrypted TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (
    mime_type IN (
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'audio/mpeg',
      'audio/mp4',
      'audio/wav'
    )
  ),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  sha256_checksum TEXT NOT NULL CHECK (sha256_checksum ~ '^[a-f0-9]{64}$'),
  scan_status public.scan_status NOT NULL DEFAULT 'pending',
  scanned_at TIMESTAMPTZ NULL,
  scan_detail TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_report_attachments_report_scan
  ON public.report_attachments (report_id, scan_status);

-- 10. case_assignments
CREATE TABLE public.case_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  counselor_teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  assigned_by_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_primary BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unassigned_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_case_assignments_primary_active
  ON public.case_assignments (report_id)
  WHERE is_primary = true AND is_active = true;

CREATE INDEX idx_case_assignments_counselor_active
  ON public.case_assignments (counselor_teacher_id, is_active);

-- 11. case_notes (internal counselor notes; hidden from students and admin)
CREATE TABLE public.case_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  author_teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  content_encrypted TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_notes_report_created
  ON public.case_notes (report_id, created_at DESC);

-- 12. case_messages
CREATE TABLE public.case_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  sender_type public.message_sender_type NOT NULL,
  sender_profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  body_encrypted TEXT NOT NULL,
  encryption_key_id TEXT NOT NULL,
  is_read_by_counselor BOOLEAN NOT NULL DEFAULT false,
  is_read_by_reporter BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_case_messages_anonymous_sender CHECK (
    (sender_type = 'anonymous_reporter' AND sender_profile_id IS NULL)
    OR (sender_type <> 'anonymous_reporter')
  )
);

CREATE INDEX idx_case_messages_report_created
  ON public.case_messages (report_id, created_at ASC);

-- 13. case_status_history (append-only)
CREATE TABLE public.case_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  from_status public.report_status NULL,
  to_status public.report_status NOT NULL,
  from_urgency public.urgency_level NULL,
  to_urgency public.urgency_level NULL,
  changed_by_profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason_encrypted TEXT NULL,
  encryption_key_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_status_history_report_created
  ON public.case_status_history (report_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 4. Counseling Sessions & Private Counseling Records
-- ----------------------------------------------------------------------------

-- 14. counseling_sessions
CREATE TABLE public.counseling_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NULL REFERENCES public.reports(id) ON DELETE SET NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  counselor_teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  mode public.counseling_mode NOT NULL,
  status public.session_status NOT NULL DEFAULT 'requested',
  scheduled_start_at TIMESTAMPTZ NOT NULL,
  scheduled_end_at TIMESTAMPTZ NOT NULL,
  location_or_link_encrypted TEXT NOT NULL,
  topic_encrypted TEXT NULL,
  encryption_key_id TEXT NOT NULL,
  created_by_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_counseling_time_range CHECK (scheduled_end_at > scheduled_start_at)
);

CREATE INDEX idx_counseling_sessions_student
  ON public.counseling_sessions (student_id, scheduled_start_at DESC);
CREATE INDEX idx_counseling_sessions_counselor
  ON public.counseling_sessions (counselor_teacher_id, scheduled_start_at ASC);

-- 15. counseling_records (strictly isolated to owning counselor)
CREATE TABLE public.counseling_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.counseling_sessions(id) ON DELETE CASCADE,
  counselor_teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  assessment_encrypted TEXT NOT NULL,
  summary_encrypted TEXT NOT NULL,
  follow_up_plan_encrypted TEXT NULL,
  risk_level public.urgency_level NOT NULL DEFAULT 'low',
  encryption_key_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_counseling_records_counselor
  ON public.counseling_records (counselor_teacher_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Anonymous Access & Privacy Consent Tables
-- ----------------------------------------------------------------------------

-- 16. anonymous_access (no IP address, User-Agent, or device fingerprint)
CREATE TABLE public.anonymous_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL UNIQUE REFERENCES public.reports(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  recovery_code_hash TEXT NOT NULL CHECK (recovery_code_hash ~ '^[a-f0-9]{64}$'),
  token_version INTEGER NOT NULL DEFAULT 1 CHECK (token_version >= 1),
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  last_accessed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_anonymous_access_token_hash ON public.anonymous_access (token_hash);
CREATE INDEX idx_anonymous_access_expires ON public.anonymous_access (expires_at);

-- 17. consent_records
CREATE TABLE public.consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  report_id UUID NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (
    consent_type IN ('report_submission', 'counseling_service', 'whatsapp_notification')
  ),
  policy_version TEXT NOT NULL,
  granted BOOLEAN NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_consent_records_profile ON public.consent_records (profile_id);
CREATE INDEX idx_consent_records_report ON public.consent_records (report_id);

-- ----------------------------------------------------------------------------
-- 6. Notifications, Wablas Outbox, Settings & Audit Tables
-- ----------------------------------------------------------------------------

-- 18. notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  report_id UUID NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  event_type public.notification_event_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_recipient_unread
  ON public.notifications (recipient_profile_id, is_read, created_at DESC);

-- 19. notification_outbox
CREATE TABLE public.notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_id TEXT NOT NULL UNIQUE,
  event_type public.notification_event_type NOT NULL,
  report_id UUID NULL REFERENCES public.reports(id) ON DELETE SET NULL,
  recipient_phone_e164 TEXT NOT NULL CHECK (recipient_phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  message_text TEXT NOT NULL CHECK (char_length(trim(message_text)) BETWEEN 5 AND 1000),
  priority SMALLINT NOT NULL DEFAULT 10,
  status public.outbox_status NOT NULL DEFAULT 'pending',
  attempt_count SMALLINT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts SMALLINT NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 10),
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ NULL,
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_outbox_dispatch
  ON public.notification_outbox (priority DESC, next_retry_at ASC)
  WHERE status IN ('pending', 'failed');

-- 20. notification_logs (append-only)
CREATE TABLE public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id UUID NULL REFERENCES public.notification_outbox(id) ON DELETE SET NULL,
  reference_id TEXT NOT NULL,
  attempt_number SMALLINT NOT NULL CHECK (attempt_number >= 1),
  provider_message_id TEXT NULL,
  http_status INTEGER NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'delivered', 'read', 'failed', 'rejected')),
  provider_payload JSONB NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notification_logs_outbox
  ON public.notification_logs (outbox_id, attempt_number);
CREATE INDEX idx_notification_logs_provider_id
  ON public.notification_logs (provider_message_id);

-- 21. system_settings
CREATE TABLE public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE CHECK (key ~ '^[a-z0-9_.-]+$'),
  value JSONB NOT NULL,
  description TEXT NOT NULL,
  is_sensitive BOOLEAN NOT NULL DEFAULT false,
  updated_by_profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 22. audit_logs (append-only)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role public.user_role NULL,
  action TEXT NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 100),
  resource_type TEXT NOT NULL CHECK (char_length(trim(resource_type)) BETWEEN 2 AND 100),
  resource_id UUID NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_action_resource
  ON public.audit_logs (action, resource_type, created_at DESC);
