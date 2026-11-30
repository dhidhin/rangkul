-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0004: Management k-Anonymity RPCs
-- Enforces role = 'management' and suppresses class breakdowns with < 3 reports.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.assert_management_role()
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF public.current_app_role() IS DISTINCT FROM 'management'::public.user_role THEN
    RAISE EXCEPTION 'Forbidden: management role required.'
      USING ERRCODE = '42501';
  END IF;
END;
$$;

-- 1. Executive Overview KPIs
CREATE OR REPLACE FUNCTION public.get_management_overview(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  total_reports BIGINT,
  open_reports BIGINT,
  resolved_reports BIGINT,
  critical_reports BIGINT,
  avg_first_response_minutes NUMERIC,
  avg_resolution_hours NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  PERFORM public.assert_management_role();

  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT AS total_reports,
    COUNT(*) FILTER (
      WHERE r.status IN ('submitted', 'reviewing', 'accepted', 'in_progress', 'follow_up')
    )::BIGINT AS open_reports,
    COUNT(*) FILTER (WHERE r.status IN ('resolved', 'closed'))::BIGINT AS resolved_reports,
    COUNT(*) FILTER (WHERE r.urgency = 'critical')::BIGINT AS critical_reports,
    ROUND(
      AVG(EXTRACT(EPOCH FROM (r.first_responded_at - r.created_at)) / 60.0)
      FILTER (WHERE r.first_responded_at IS NOT NULL),
      2
    ) AS avg_first_response_minutes,
    ROUND(
      AVG(EXTRACT(EPOCH FROM (r.resolved_at - r.created_at)) / 3600.0)
      FILTER (WHERE r.resolved_at IS NOT NULL),
      2
    ) AS avg_resolution_hours
  FROM public.reports r
  WHERE (p_from IS NULL OR r.created_at >= p_from)
    AND (p_to IS NULL OR r.created_at <= p_to);
END;
$$;

-- 2. Category Breakdown
CREATE OR REPLACE FUNCTION public.get_management_category_stats(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  category_id UUID,
  category_name TEXT,
  total_count BIGINT,
  resolved_count BIGINT,
  critical_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  PERFORM public.assert_management_role();

  RETURN QUERY
  SELECT
    c.id AS category_id,
    c.name AS category_name,
    COUNT(r.id)::BIGINT AS total_count,
    COUNT(r.id) FILTER (WHERE r.status IN ('resolved', 'closed'))::BIGINT AS resolved_count,
    COUNT(r.id) FILTER (WHERE r.urgency = 'critical')::BIGINT AS critical_count
  FROM public.categories c
  LEFT JOIN public.reports r
    ON r.category_id = c.id
    AND (p_from IS NULL OR r.created_at >= p_from)
    AND (p_to IS NULL OR r.created_at <= p_to)
  WHERE c.is_active = true
  GROUP BY c.id, c.name, c.display_order
  ORDER BY total_count DESC, c.display_order ASC;
END;
$$;

-- 3. Class Breakdown with k-Anonymity Suppression (minimum k = 3 enforced)
CREATE OR REPLACE FUNCTION public.get_management_class_stats(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL,
  p_min_k INTEGER DEFAULT 3
)
RETURNS TABLE (
  class_label TEXT,
  grade_level SMALLINT,
  total_count BIGINT,
  is_suppressed BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_min_k INTEGER := GREATEST(COALESCE(p_min_k, 3), 3);
BEGIN
  PERFORM public.assert_management_role();

  RETURN QUERY
  WITH per_class AS (
    SELECT
      r.reported_class_id,
      c.name AS class_name,
      c.grade_level,
      COUNT(*)::BIGINT AS cnt
    FROM public.reports r
    LEFT JOIN public.classes c ON c.id = r.reported_class_id
    WHERE (p_from IS NULL OR r.created_at >= p_from)
      AND (p_to IS NULL OR r.created_at <= p_to)
    GROUP BY r.reported_class_id, c.name, c.grade_level
  ),
  visible_classes AS (
    SELECT
      pc.class_name AS class_label,
      pc.grade_level,
      pc.cnt AS total_count,
      false AS is_suppressed
    FROM per_class pc
    WHERE pc.reported_class_id IS NOT NULL
      AND pc.cnt >= v_min_k
  ),
  suppressed_bucket AS (
    SELECT
      'Kelas Lainnya (< 3 laporan)'::TEXT AS class_label,
      NULL::SMALLINT AS grade_level,
      COALESCE(SUM(pc.cnt), 0)::BIGINT AS total_count,
      true AS is_suppressed
    FROM per_class pc
    WHERE pc.reported_class_id IS NULL
      OR pc.cnt < v_min_k
  )
  SELECT v.class_label, v.grade_level, v.total_count, v.is_suppressed
  FROM visible_classes v
  UNION ALL
  SELECT s.class_label, s.grade_level, s.total_count, s.is_suppressed
  FROM suppressed_bucket s
  WHERE s.total_count > 0
  ORDER BY is_suppressed ASC, total_count DESC;
END;
$$;

-- 4. Time-Series Trends (week / month)
CREATE OR REPLACE FUNCTION public.get_management_trends(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL,
  p_granularity TEXT DEFAULT 'month'
)
RETURNS TABLE (
  period_start TIMESTAMPTZ,
  submitted_count BIGINT,
  resolved_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_granularity TEXT := CASE
    WHEN p_granularity IN ('week', 'month') THEN p_granularity
    ELSE 'month'
  END;
BEGIN
  PERFORM public.assert_management_role();

  RETURN QUERY
  SELECT
    date_trunc(v_granularity, r.created_at) AS period_start,
    COUNT(*)::BIGINT AS submitted_count,
    COUNT(*) FILTER (WHERE r.status IN ('resolved', 'closed'))::BIGINT AS resolved_count
  FROM public.reports r
  WHERE (p_from IS NULL OR r.created_at >= p_from)
    AND (p_to IS NULL OR r.created_at <= p_to)
  GROUP BY date_trunc(v_granularity, r.created_at)
  ORDER BY period_start ASC;
END;
$$;

-- 5. SLA Response-Time Evaluation by Urgency
CREATE OR REPLACE FUNCTION public.get_management_sla_metrics(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  urgency public.urgency_level,
  sla_target_minutes INTEGER,
  total_reports BIGINT,
  responded_reports BIGINT,
  within_sla_count BIGINT,
  avg_response_minutes NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  PERFORM public.assert_management_role();

  RETURN QUERY
  WITH targets AS (
    SELECT 'critical'::public.urgency_level AS u, 15 AS target_min
    UNION ALL SELECT 'high'::public.urgency_level, 240
    UNION ALL SELECT 'medium'::public.urgency_level, 1440
    UNION ALL SELECT 'low'::public.urgency_level, 2880
  )
  SELECT
    t.u AS urgency,
    t.target_min AS sla_target_minutes,
    COUNT(r.id)::BIGINT AS total_reports,
    COUNT(r.id) FILTER (WHERE r.first_responded_at IS NOT NULL)::BIGINT AS responded_reports,
    COUNT(r.id) FILTER (
      WHERE r.first_responded_at IS NOT NULL
        AND EXTRACT(EPOCH FROM (r.first_responded_at - r.created_at)) / 60.0 <= t.target_min
    )::BIGINT AS within_sla_count,
    ROUND(
      AVG(EXTRACT(EPOCH FROM (r.first_responded_at - r.created_at)) / 60.0)
      FILTER (WHERE r.first_responded_at IS NOT NULL),
      2
    ) AS avg_response_minutes
  FROM targets t
  LEFT JOIN public.reports r
    ON r.urgency = t.u
    AND (p_from IS NULL OR r.created_at >= p_from)
    AND (p_to IS NULL OR r.created_at <= p_to)
  GROUP BY t.u, t.target_min
  ORDER BY t.target_min ASC;
END;
$$;

-- Restrict RPC execution strictly
REVOKE ALL ON FUNCTION public.assert_management_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_management_overview(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_management_category_stats(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_management_class_stats(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_management_trends(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_management_sla_metrics(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_management_overview(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_management_category_stats(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_management_class_stats(TIMESTAMPTZ, TIMESTAMPTZ, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_management_trends(TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_management_sla_metrics(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
