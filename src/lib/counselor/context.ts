import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/api/response";
import type { NextResponse } from "next/server";

export interface ActiveCounselorContext {
  teacherId: string;
  profileId: string;
  isOnDuty: boolean;
}

export async function getActiveCounselorContext(
  supabase: SupabaseClient,
  profileId: string,
): Promise<ActiveCounselorContext | null> {
  const { data, error } = await supabase
    .from("teachers")
    .select("id, profile_id, is_on_duty, is_counselor, is_active")
    .eq("profile_id", profileId)
    .eq("is_counselor", true)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    teacherId: data.id as string,
    profileId: data.profile_id as string,
    isOnDuty: Boolean(data.is_on_duty),
  };
}

export function counselorInactiveResponse(requestId: string): NextResponse {
  return apiError(
    "COUNSELOR_PROFILE_INACTIVE",
    "Akun Anda belum terdaftar atau tidak aktif sebagai Guru BK pada master guru.",
    403,
    undefined,
    requestId,
  );
}

/**
 * Fetches ONLY display names (id -> full_name) for authorized counselor views
 * without weakening strict profiles RLS for other roles.
 */
export async function loadSafeProfileNames(
  profileIds: readonly string[],
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(profileIds.filter(Boolean)));
  if (unique.length === 0) {
    return new Map();
  }

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("id, full_name")
    .in("id", unique);

  return new Map(
    (data ?? []).map((p) => [p.id as string, p.full_name as string]),
  );
}
