import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export interface ActiveStudentRecord {
  id: string;
  classId: string;
  nisn: string;
  className: string | null;
}

export async function getActiveStudentForProfile(
  supabase: SupabaseClient,
  profileId: string,
): Promise<ActiveStudentRecord | null> {
  const { data, error } = await supabase
    .from("students")
    .select("id, class_id, nisn, is_active, classes(name)")
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const cls = data.classes as unknown as { name: string } | null;
  return {
    id: data.id as string,
    classId: data.class_id as string,
    nisn: data.nisn as string,
    className: cls?.name ?? null,
  };
}

export async function assertStudentOwnsReport(
  supabase: SupabaseClient,
  reportId: string,
  profileId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("report_identities")
    .select("id")
    .eq("report_id", reportId)
    .eq("profile_id", profileId)
    .maybeSingle();

  return !error && Boolean(data);
}
