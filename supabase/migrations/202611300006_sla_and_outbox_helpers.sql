-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0006: SLA Escalation & Outbox Helpers
-- Enqueues redacted critical SLA escalations (>15m unresponded) and due
-- follow-up reminders into notification_outbox.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enqueue_overdue_critical_escalations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sla_minutes INTEGER := 15;
  v_wablas_enabled BOOLEAN := true;
  v_inserted_count INTEGER := 0;
  v_rows INTEGER := 0;
BEGIN
  SELECT COALESCE((value)::TEXT::INTEGER, 15) INTO v_sla_minutes
  FROM public.system_settings
  WHERE key = 'critical_sla_minutes';

  v_sla_minutes := GREATEST(COALESCE(v_sla_minutes, 15), 5);

  SELECT COALESCE((value)::TEXT::BOOLEAN, true) INTO v_wablas_enabled
  FROM public.system_settings
  WHERE key = 'wablas_notifications_enabled';

  IF NOT v_wablas_enabled THEN
    RETURN 0;
  END IF;

  -- 1. Escalate critical reports without first_responded_at past critical SLA
  INSERT INTO public.notification_outbox (
    reference_id,
    event_type,
    report_id,
    recipient_phone_e164,
    message_text,
    priority,
    status
  )
  SELECT
    'critical_sla_escalation:' || r.id::TEXT || ':' || t.profile_id::TEXT,
    'critical_report'::public.notification_event_type,
    r.id,
    t.whatsapp_phone_e164,
    '[Rangkul - ESKALASI SLA KRITIS] Laporan darurat ' || r.report_number ||
      ' belum direspons melewati target ' || v_sla_minutes::TEXT ||
      ' menit. Mohon segera buka Workspace Guru BK.',
    100,
    'pending'::public.outbox_status
  FROM public.reports r
  CROSS JOIN public.teachers t
  WHERE r.urgency = 'critical'::public.urgency_level
    AND r.status IN ('submitted', 'reviewing')
    AND r.first_responded_at IS NULL
    AND r.created_at <= now() - make_interval(mins => v_sla_minutes)
    AND t.is_counselor = true
    AND t.is_active = true
    AND t.whatsapp_phone_e164 IS NOT NULL
  ON CONFLICT (reference_id) DO NOTHING;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  v_inserted_count := v_inserted_count + v_rows;

  -- 2. Enqueue due follow-up reminders (daily idempotent slot)
  INSERT INTO public.notification_outbox (
    reference_id,
    event_type,
    report_id,
    recipient_phone_e164,
    message_text,
    priority,
    status
  )
  SELECT
    'follow_up_due:' || r.id::TEXT || ':' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || ':' || t.profile_id::TEXT,
    'follow_up_due'::public.notification_event_type,
    r.id,
    t.whatsapp_phone_e164,
    '[Rangkul] Pengingat tindak lanjut kasus ' || r.report_number ||
      ' telah memasuki tenggat waktu. Silakan perbarui status penanganan di Workspace Guru BK.',
    30,
    'pending'::public.outbox_status
  FROM public.reports r
  JOIN public.case_assignments ca
    ON ca.report_id = r.id AND ca.is_active = true
  JOIN public.teachers t
    ON t.id = ca.counselor_teacher_id
  WHERE r.status = 'follow_up'::public.report_status
    AND r.follow_up_due_at IS NOT NULL
    AND r.follow_up_due_at <= now()
    AND t.is_counselor = true
    AND t.is_active = true
    AND t.whatsapp_phone_e164 IS NOT NULL
  ON CONFLICT (reference_id) DO NOTHING;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  v_inserted_count := v_inserted_count + v_rows;

  RETURN v_inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_overdue_critical_escalations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_overdue_critical_escalations() TO service_role;

-- Schedule pg_cron jobs in Supabase production environments where pg_cron is enabled
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'rangkul-process-notification-outbox',
      '* * * * *',
      $cron$
      SELECT net.http_post(
        url := current_setting('app.settings.supabase_url', true) || '/functions/v1/process-notification-outbox',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret', current_setting('app.settings.internal_edge_secret', true)
        ),
        body := '{}'::jsonb
      );
      $cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Safely ignore if pg_cron / pg_net are not installed in local/test DB.
  NULL;
END;
$$;
