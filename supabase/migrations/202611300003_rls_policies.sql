-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0003: Strict RLS Policies (22 Tables)
-- Hard guarantees:
--   1. Admin has ZERO access to reports, identities, notes, chat, counseling,
--      or anonymous_access.
--   2. Management has ZERO direct access to reports/identities/counseling;
--      aggregates flow exclusively through k-anonymity RPCs (Migration 0004).
--   3. Students can access ONLY their own identified reports & never see
--      case_notes or counseling_records.
--   4. Counselors see case data, while counseling_records are isolated to the
--      owning counselor.
-- ============================================================================

-- Enable RLS on all 22 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counseling_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counseling_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anonymous_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Tighten baseline table privileges (deny-by-default before explicit grants)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- ----------------------------------------------------------------------------
-- Table Grants (scoped further by RLS policies below)
-- ----------------------------------------------------------------------------
GRANT SELECT ON public.categories TO anon;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated;
GRANT SELECT, INSERT ON public.report_identities TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.report_parties TO authenticated;
GRANT SELECT, INSERT ON public.report_attachments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.case_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.case_notes TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.case_messages TO authenticated;
GRANT SELECT, INSERT ON public.case_status_history TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.counseling_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.counseling_records TO authenticated;
GRANT SELECT, INSERT ON public.consent_records TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT ON public.notification_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.system_settings TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
-- Intentionally NO grants to anon or authenticated on:
--   public.anonymous_access
--   public.notification_outbox

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
CREATE POLICY profiles_select_own_or_admin_or_counselors
  ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.current_app_role() = 'admin'::public.user_role
    OR (
      public.is_active_counselor()
      AND role = 'counselor'::public.user_role
    )
  );

CREATE POLICY profiles_insert_admin_only
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY profiles_update_own_or_admin
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    id = auth.uid()
    OR public.current_app_role() = 'admin'::public.user_role
  )
  WITH CHECK (
    id = auth.uid()
    OR public.current_app_role() = 'admin'::public.user_role
  );

-- ----------------------------------------------------------------------------
-- 2. classes
-- ----------------------------------------------------------------------------
CREATE POLICY classes_select_active_or_admin
  ON public.classes FOR SELECT TO authenticated
  USING (
    public.current_app_role() = 'admin'::public.user_role
    OR (
      is_active = true
      AND public.current_app_role() IN ('student', 'counselor', 'management')
    )
  );

CREATE POLICY classes_admin_insert
  ON public.classes FOR INSERT TO authenticated
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY classes_admin_update
  ON public.classes FOR UPDATE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role)
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY classes_admin_delete
  ON public.classes FOR DELETE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);

-- ----------------------------------------------------------------------------
-- 3. students
-- ----------------------------------------------------------------------------
CREATE POLICY students_select_scoped
  ON public.students FOR SELECT TO authenticated
  USING (
    public.current_app_role() = 'admin'::public.user_role
    OR (is_active = true AND public.is_active_counselor())
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND profile_id = auth.uid()
    )
  );

CREATE POLICY students_admin_insert
  ON public.students FOR INSERT TO authenticated
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY students_admin_update
  ON public.students FOR UPDATE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role)
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY students_admin_delete
  ON public.students FOR DELETE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);

-- ----------------------------------------------------------------------------
-- 4. teachers
-- ----------------------------------------------------------------------------
CREATE POLICY teachers_select_scoped
  ON public.teachers FOR SELECT TO authenticated
  USING (
    public.current_app_role() = 'admin'::public.user_role
    OR (is_active = true AND public.is_active_counselor())
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND is_active = true
      AND is_counselor = true
    )
  );

CREATE POLICY teachers_admin_insert
  ON public.teachers FOR INSERT TO authenticated
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY teachers_admin_update
  ON public.teachers FOR UPDATE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role)
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY teachers_admin_delete
  ON public.teachers FOR DELETE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);

-- ----------------------------------------------------------------------------
-- 5. categories
-- ----------------------------------------------------------------------------
CREATE POLICY categories_select_anon_active
  ON public.categories FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY categories_select_auth
  ON public.categories FOR SELECT TO authenticated
  USING (
    public.current_app_role() = 'admin'::public.user_role
    OR (is_active = true AND public.current_app_role() IS NOT NULL)
  );

CREATE POLICY categories_admin_insert
  ON public.categories FOR INSERT TO authenticated
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY categories_admin_update
  ON public.categories FOR UPDATE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role)
  WITH CHECK (public.current_app_role() = 'admin'::public.user_role);

CREATE POLICY categories_admin_delete
  ON public.categories FOR DELETE TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);

-- ----------------------------------------------------------------------------
-- 6. reports (Admin & Management DENIED; Student = own identified; Counselor = active BK)
-- ----------------------------------------------------------------------------
CREATE POLICY reports_select_counselor_or_owner_student
  ON public.reports FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(id)
    )
  );

CREATE POLICY reports_insert_student_identified_only
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (
    public.current_app_role() = 'student'::public.user_role
    AND is_anonymous = false
  );

CREATE POLICY reports_update_counselor_only
  ON public.reports FOR UPDATE TO authenticated
  USING (public.is_active_counselor())
  WITH CHECK (public.is_active_counselor());

-- ----------------------------------------------------------------------------
-- 7. report_identities (Admin & Management DENIED)
-- ----------------------------------------------------------------------------
CREATE POLICY report_identities_select_counselor_or_own
  ON public.report_identities FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND profile_id = auth.uid()
    )
  );

CREATE POLICY report_identities_insert_student_own
  ON public.report_identities FOR INSERT TO authenticated
  WITH CHECK (
    public.current_app_role() = 'student'::public.user_role
    AND profile_id = auth.uid()
    AND student_id = public.current_student_id()
  );

-- ----------------------------------------------------------------------------
-- 8. report_parties
-- ----------------------------------------------------------------------------
CREATE POLICY report_parties_select_counselor_or_owner
  ON public.report_parties FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY report_parties_insert_counselor_or_owner
  ON public.report_parties FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY report_parties_update_counselor_only
  ON public.report_parties FOR UPDATE TO authenticated
  USING (public.is_active_counselor())
  WITH CHECK (public.is_active_counselor());

-- ----------------------------------------------------------------------------
-- 9. report_attachments
-- ----------------------------------------------------------------------------
CREATE POLICY report_attachments_select_counselor_or_owner
  ON public.report_attachments FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY report_attachments_insert_counselor_or_owner
  ON public.report_attachments FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND uploaded_by_profile_id = auth.uid()
      AND public.is_student_report_owner(report_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 10. case_assignments (Counselor only)
-- ----------------------------------------------------------------------------
CREATE POLICY case_assignments_select_counselor
  ON public.case_assignments FOR SELECT TO authenticated
  USING (public.is_active_counselor());

CREATE POLICY case_assignments_insert_counselor
  ON public.case_assignments FOR INSERT TO authenticated
  WITH CHECK (public.is_active_counselor());

CREATE POLICY case_assignments_update_counselor
  ON public.case_assignments FOR UPDATE TO authenticated
  USING (public.is_active_counselor())
  WITH CHECK (public.is_active_counselor());

-- ----------------------------------------------------------------------------
-- 11. case_notes (Counselor only; Student & Admin DENIED)
-- ----------------------------------------------------------------------------
CREATE POLICY case_notes_select_counselor
  ON public.case_notes FOR SELECT TO authenticated
  USING (public.is_active_counselor());

CREATE POLICY case_notes_insert_counselor
  ON public.case_notes FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    AND author_teacher_id = public.current_teacher_id()
  );

CREATE POLICY case_notes_update_author_counselor
  ON public.case_notes FOR UPDATE TO authenticated
  USING (
    public.is_active_counselor()
    AND author_teacher_id = public.current_teacher_id()
  )
  WITH CHECK (
    public.is_active_counselor()
    AND author_teacher_id = public.current_teacher_id()
  );

-- ----------------------------------------------------------------------------
-- 12. case_messages
-- ----------------------------------------------------------------------------
CREATE POLICY case_messages_select_counselor_or_owner
  ON public.case_messages FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY case_messages_insert_counselor_or_owner
  ON public.case_messages FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.is_active_counselor()
      AND sender_type IN ('counselor'::public.message_sender_type, 'system'::public.message_sender_type)
      AND (sender_profile_id = auth.uid() OR sender_type = 'system'::public.message_sender_type)
    )
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND sender_type = 'student'::public.message_sender_type
      AND sender_profile_id = auth.uid()
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY case_messages_update_read_flags
  ON public.case_messages FOR UPDATE TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  )
  WITH CHECK (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 13. case_status_history (append-only)
-- ----------------------------------------------------------------------------
CREATE POLICY case_status_history_select_counselor_or_owner
  ON public.case_status_history FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND public.is_student_report_owner(report_id)
    )
  );

CREATE POLICY case_status_history_insert_counselor_or_initial_student
  ON public.case_status_history FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND to_status = 'submitted'::public.report_status
      AND changed_by_profile_id = auth.uid()
      AND public.is_student_report_owner(report_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 14. counseling_sessions
-- ----------------------------------------------------------------------------
CREATE POLICY counseling_sessions_select_counselor_or_student
  ON public.counseling_sessions FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND student_id = public.current_student_id()
    )
  );

CREATE POLICY counseling_sessions_insert_counselor_or_student_request
  ON public.counseling_sessions FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    OR (
      public.current_app_role() = 'student'::public.user_role
      AND student_id = public.current_student_id()
      AND status = 'requested'::public.session_status
      AND created_by_profile_id = auth.uid()
    )
  );

CREATE POLICY counseling_sessions_update_counselor_only
  ON public.counseling_sessions FOR UPDATE TO authenticated
  USING (public.is_active_counselor())
  WITH CHECK (public.is_active_counselor());

-- ----------------------------------------------------------------------------
-- 15. counseling_records (Strictly isolated to owning counselor ONLY)
-- ----------------------------------------------------------------------------
CREATE POLICY counseling_records_select_owner_counselor
  ON public.counseling_records FOR SELECT TO authenticated
  USING (
    public.is_active_counselor()
    AND counselor_teacher_id = public.current_teacher_id()
  );

CREATE POLICY counseling_records_insert_owner_counselor
  ON public.counseling_records FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_counselor()
    AND counselor_teacher_id = public.current_teacher_id()
  );

CREATE POLICY counseling_records_update_owner_counselor
  ON public.counseling_records FOR UPDATE TO authenticated
  USING (
    public.is_active_counselor()
    AND counselor_teacher_id = public.current_teacher_id()
  )
  WITH CHECK (
    public.is_active_counselor()
    AND counselor_teacher_id = public.current_teacher_id()
  );

-- ----------------------------------------------------------------------------
-- 16. anonymous_access (service_role only — zero client policies)
-- ----------------------------------------------------------------------------
-- RLS enabled with no policies for anon/authenticated -> default DENY all.

-- ----------------------------------------------------------------------------
-- 17. consent_records
-- ----------------------------------------------------------------------------
CREATE POLICY consent_records_select_own_or_counselor
  ON public.consent_records FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR (public.is_active_counselor() AND report_id IS NOT NULL)
  );

CREATE POLICY consent_records_insert_own
  ON public.consent_records FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 18. notifications
-- ----------------------------------------------------------------------------
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_profile_id = auth.uid());

CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_profile_id = auth.uid())
  WITH CHECK (recipient_profile_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 19. notification_outbox (service_role only — zero client policies)
-- ----------------------------------------------------------------------------
-- RLS enabled with no policies for anon/authenticated -> default DENY all.

-- ----------------------------------------------------------------------------
-- 20. notification_logs (Admin technical read-only)
-- ----------------------------------------------------------------------------
CREATE POLICY notification_logs_select_admin
  ON public.notification_logs FOR SELECT TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);

-- ----------------------------------------------------------------------------
-- 21. system_settings
-- ----------------------------------------------------------------------------
CREATE POLICY system_settings_select_non_sensitive
  ON public.system_settings FOR SELECT TO authenticated
  USING (
    is_sensitive = false
    AND public.current_app_role() IS NOT NULL
  );

CREATE POLICY system_settings_admin_insert
  ON public.system_settings FOR INSERT TO authenticated
  WITH CHECK (
    public.current_app_role() = 'admin'::public.user_role
    AND is_sensitive = false
  );

CREATE POLICY system_settings_admin_update
  ON public.system_settings FOR UPDATE TO authenticated
  USING (
    public.current_app_role() = 'admin'::public.user_role
    AND is_sensitive = false
  )
  WITH CHECK (
    public.current_app_role() = 'admin'::public.user_role
    AND is_sensitive = false
  );

-- ----------------------------------------------------------------------------
-- 22. audit_logs (Admin technical read-only; append-only via service_role)
-- ----------------------------------------------------------------------------
CREATE POLICY audit_logs_select_admin
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.current_app_role() = 'admin'::public.user_role);
