import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { writeAuditLog } from "@/lib/security/audit";
import { assignCaseSchema } from "@/lib/validations/counselor";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(request, assignCaseSchema, auth.requestId);
  if (!body.ok) return body.response;

  const { data: targetCounselor } = await auth.supabase
    .from("teachers")
    .select("id")
    .eq("id", body.data.counselor_teacher_id)
    .eq("is_counselor", true)
    .eq("is_active", true)
    .maybeSingle();

  if (!targetCounselor) {
    return apiError(
      "COUNSELOR_NOT_FOUND",
      "Guru BK target tidak ditemukan atau tidak aktif.",
      400,
      undefined,
      auth.requestId,
    );
  }

  if (body.data.is_primary) {
    await auth.supabase
      .from("case_assignments")
      .update({
        is_active: false,
        unassigned_at: new Date().toISOString(),
      })
      .eq("report_id", idCheck.id)
      .eq("is_primary", true)
      .eq("is_active", true);
  }

  const { data: assigned, error } = await auth.supabase
    .from("case_assignments")
    .insert({
      report_id: idCheck.id,
      counselor_teacher_id: body.data.counselor_teacher_id,
      assigned_by_profile_id: auth.user.id,
      is_primary: body.data.is_primary,
      is_active: true,
    })
    .select("id, counselor_teacher_id, is_primary, assigned_at")
    .single();

  if (error || !assigned) {
    return apiError(
      "ASSIGN_FAILED",
      "Gagal menugaskan kasus ke Guru BK.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_CASE_ASSIGNED",
    resourceType: "case_assignments",
    resourceId: assigned.id as string,
    metadata: {
      report_id: idCheck.id,
      counselor_teacher_id: body.data.counselor_teacher_id,
      is_primary: body.data.is_primary,
    },
  });

  return apiSuccess(assigned, { status: 201, requestId: auth.requestId });
}
