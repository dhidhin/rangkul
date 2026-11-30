-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0002: Triggers & Security Helpers
-- ============================================================================

-- 1. Automatic updated_at maintenance
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_teachers_updated_at
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_report_parties_updated_at
  BEFORE UPDATE ON public.report_parties
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_case_notes_updated_at
  BEFORE UPDATE ON public.case_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_counseling_sessions_updated_at
  BEFORE UPDATE ON public.counseling_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_counseling_records_updated_at
  BEFORE UPDATE ON public.counseling_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_anonymous_access_updated_at
  BEFORE UPDATE ON public.anonymous_access
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_notification_outbox_updated_at
  BEFORE UPDATE ON public.notification_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Append-only immutability protection
CREATE OR REPLACE FUNCTION public.prevent_mutation_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are forbidden.', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_case_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.case_status_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation_append_only();

CREATE TRIGGER trg_notification_logs_immutable
  BEFORE UPDATE OR DELETE ON public.notification_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation_append_only();

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation_append_only();

-- 3. Strict domain separation triggers
CREATE OR REPLACE FUNCTION public.enforce_report_identity_non_anonymous()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_anonymous BOOLEAN;
BEGIN
  SELECT r.is_anonymous INTO v_is_anonymous
  FROM public.reports r
  WHERE r.id = NEW.report_id;

  IF v_is_anonymous IS NULL THEN
    RAISE EXCEPTION 'Referenced report % does not exist.', NEW.report_id
      USING ERRCODE = '23503';
  END IF;

  IF v_is_anonymous = true THEN
    RAISE EXCEPTION 'Anonymous reports cannot be linked to report_identities.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_report_identities_non_anonymous
  BEFORE INSERT OR UPDATE ON public.report_identities
  FOR EACH ROW EXECUTE FUNCTION public.enforce_report_identity_non_anonymous();

CREATE OR REPLACE FUNCTION public.enforce_anonymous_access_is_anonymous()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_anonymous BOOLEAN;
BEGIN
  SELECT r.is_anonymous INTO v_is_anonymous
  FROM public.reports r
  WHERE r.id = NEW.report_id;

  IF v_is_anonymous IS NULL THEN
    RAISE EXCEPTION 'Referenced report % does not exist.', NEW.report_id
      USING ERRCODE = '23503';
  END IF;

  IF v_is_anonymous = false THEN
    RAISE EXCEPTION 'anonymous_access can only be created for anonymous reports.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_anonymous_access_only_anonymous
  BEFORE INSERT OR UPDATE ON public.anonymous_access
  FOR EACH ROW EXECUTE FUNCTION public.enforce_anonymous_access_is_anonymous();

CREATE OR REPLACE FUNCTION public.enforce_counseling_record_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_counselor_id UUID;
BEGIN
  SELECT cs.counselor_teacher_id INTO v_session_counselor_id
  FROM public.counseling_sessions cs
  WHERE cs.id = NEW.session_id;

  IF v_session_counselor_id IS NULL THEN
    RAISE EXCEPTION 'Counseling session % does not exist.', NEW.session_id
      USING ERRCODE = '23503';
  END IF;

  IF NEW.counselor_teacher_id <> v_session_counselor_id THEN
    RAISE EXCEPTION 'Counseling record owner must match session counselor.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_counseling_records_owner
  BEFORE INSERT OR UPDATE ON public.counseling_records
  FOR EACH ROW EXECUTE FUNCTION public.enforce_counseling_record_owner();

-- 4. RLS Evaluation Helper Functions (SECURITY DEFINER with locked search_path)
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_teacher_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT t.id
  FROM public.teachers t
  JOIN public.profiles p ON p.id = t.profile_id
  WHERE t.profile_id = auth.uid()
    AND t.is_active = true
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT s.id
  FROM public.students s
  JOIN public.profiles p ON p.id = s.profile_id
  WHERE s.profile_id = auth.uid()
    AND s.is_active = true
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_counselor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.profiles p ON p.id = t.profile_id
    WHERE t.profile_id = auth.uid()
      AND p.role = 'counselor'
      AND p.is_active = true
      AND t.is_counselor = true
      AND t.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_student_report_owner(p_report_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.report_identities ri
    JOIN public.reports r ON r.id = ri.report_id
    WHERE ri.report_id = p_report_id
      AND ri.profile_id = auth.uid()
      AND r.is_anonymous = false
  );
$$;

-- Prevent non-admin users from escalating their own role or is_active flag
CREATE OR REPLACE FUNCTION public.prevent_profile_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_app_role() IS DISTINCT FROM 'admin'::public.user_role THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Only an active admin may modify user role or activation status.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_no_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_self_escalation();

-- 5. Atomic Outbox Claim Worker Function (service_role only)
CREATE OR REPLACE FUNCTION public.claim_notification_outbox_batch(p_batch_size INTEGER DEFAULT 20)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_batch_size, 20), 1), 100);
BEGIN
  RETURN QUERY
  WITH candidates AS (
    SELECT o.id
    FROM public.notification_outbox o
    WHERE o.status IN ('pending', 'failed')
      AND o.attempt_count < o.max_attempts
      AND o.next_retry_at <= now()
    ORDER BY o.priority DESC, o.next_retry_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.notification_outbox o
  SET status = 'processing',
      locked_at = now(),
      updated_at = now()
  FROM candidates c
  WHERE o.id = c.id
  RETURNING o.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_notification_outbox_batch(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_outbox_batch(INTEGER) TO service_role;
