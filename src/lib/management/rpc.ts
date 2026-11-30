import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ManagementCategoryStat,
  ManagementClassStat,
  ManagementOverviewStats,
  ManagementSlaStat,
  ManagementTrendStat,
} from "@/types/database";
import type { UrgencyLevel } from "@/types/domain";
import type { ManagementGranularity } from "@/lib/management/query";

function toInt(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export async function fetchManagementOverview(
  supabase: SupabaseClient,
  from: string | null,
  to: string | null,
): Promise<ManagementOverviewStats> {
  const { data, error } = await supabase.rpc("get_management_overview", {
    p_from: from,
    p_to: to,
  });

  if (error) {
    throw new Error(`RPC get_management_overview gagal: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    total_reports: toInt(row?.total_reports),
    open_reports: toInt(row?.open_reports),
    resolved_reports: toInt(row?.resolved_reports),
    critical_reports: toInt(row?.critical_reports),
    avg_first_response_minutes: toNullableNumber(row?.avg_first_response_minutes),
    avg_resolution_hours: toNullableNumber(row?.avg_resolution_hours),
  };
}

export async function fetchManagementCategoryStats(
  supabase: SupabaseClient,
  from: string | null,
  to: string | null,
): Promise<ManagementCategoryStat[]> {
  const { data, error } = await supabase.rpc("get_management_category_stats", {
    p_from: from,
    p_to: to,
  });

  if (error) {
    throw new Error(`RPC get_management_category_stats gagal: ${error.message}`);
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => ({
    category_id: String(row.category_id),
    category_name: String(row.category_name),
    total_count: toInt(row.total_count),
    resolved_count: toInt(row.resolved_count),
    critical_count: toInt(row.critical_count),
  }));
}

export async function fetchManagementClassStats(
  supabase: SupabaseClient,
  from: string | null,
  to: string | null,
): Promise<ManagementClassStat[]> {
  const { data, error } = await supabase.rpc("get_management_class_stats", {
    p_from: from,
    p_to: to,
    p_min_k: 3,
  });

  if (error) {
    throw new Error(`RPC get_management_class_stats gagal: ${error.message}`);
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => ({
    class_label: String(row.class_label),
    grade_level:
      row.grade_level === null || row.grade_level === undefined
        ? null
        : toInt(row.grade_level),
    total_count: toInt(row.total_count),
    is_suppressed: Boolean(row.is_suppressed),
  }));
}

export async function fetchManagementTrends(
  supabase: SupabaseClient,
  from: string | null,
  to: string | null,
  granularity: ManagementGranularity,
): Promise<ManagementTrendStat[]> {
  const { data, error } = await supabase.rpc("get_management_trends", {
    p_from: from,
    p_to: to,
    p_granularity: granularity,
  });

  if (error) {
    throw new Error(`RPC get_management_trends gagal: ${error.message}`);
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => ({
    period_start: String(row.period_start),
    submitted_count: toInt(row.submitted_count),
    resolved_count: toInt(row.resolved_count),
  }));
}

export async function fetchManagementSlaMetrics(
  supabase: SupabaseClient,
  from: string | null,
  to: string | null,
): Promise<ManagementSlaStat[]> {
  const { data, error } = await supabase.rpc("get_management_sla_metrics", {
    p_from: from,
    p_to: to,
  });

  if (error) {
    throw new Error(`RPC get_management_sla_metrics gagal: ${error.message}`);
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => ({
    urgency: String(row.urgency) as UrgencyLevel,
    sla_target_minutes: toInt(row.sla_target_minutes),
    total_reports: toInt(row.total_reports),
    responded_reports: toInt(row.responded_reports),
    within_sla_count: toInt(row.within_sla_count),
    avg_response_minutes: toNullableNumber(row.avg_response_minutes),
  }));
}
