import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { encryptOptionalField } from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { updateReportStatusSchema } from "@/lib/validations/counselor";
import { validateStatusTransition } from "@/lib/workflows/case-state-machine";
import type { ReportStatus } from "@/types/domain";

export async function PATCH(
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

  const body = await parseJsonBody(
    request,
    updateReportStatusSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data: current, error: loadErr } = await auth.supabase
    .from("reports")
    .select("id, status, first_responded_at")
    .eq("id", idCheck.id)
    .maybeSingle();

  if (loadErr || !current) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const fromStatus = current.status as ReportStatus;
  const toStatus = body.data.to_status;

  const check = validateStatusTransition({
    from: fromStatus,
    to: toStatus,
    reason: body.data.reason,
  });

  if (!check.ok) {
    return apiError(check.code, check.message, 422, undefined, auth.requestId);
  }

  const nowIso = new Date().toISOString();
  const reasonEnc = encryptOptionalField(body.data.reason?.trim() || null);
  const resolutionEnc = encryptOptionalField(
    body.data.resolution_summary?.trim() || null,
  );

  const updatePayload: Record<string, unknown> = {
    status: toStatus,
  };
  if (!current.first_responded_at) {
    updatePayload.first_responded_at = nowIso;
  }
  if (toStatus === "resolved") {
    updatePayload.resolved_at = nowIso;
  }
  if (toStatus === "closed") {
    updatePayload.closed_at = nowIso;
  }
  if (body.data.follow_up_due_at !== undefined) {
    updatePayload.follow_up_due_at = body.data.follow_up_due_at
      ? new Date(body.data.follow_up_due_at).toISOString()
      : null;
  }
  if (resolutionEnc) {
    updatePayload.resolution_summary_encrypted = resolutionEnc.ciphertext;
  }

  const { error: updateErr } = await auth.supabase
    .from("reports")
    .update(updatePayload)
    .eq("id", idCheck.id);

  if (updateErr) {
    return apiError(
      "STATUS_UPDATE_FAILED",
      "Gagal memperbarui status kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await auth.supabase.from("case_status_history").insert({
    report_id: idCheck.id,
    from_status: fromStatus,
    to_status: toStatus,
    changed_by_profile_id: auth.user.id,
    reason_encrypted: reasonEnc?.ciphertext ?? null,
    encryption_key_id: reasonEnc?.keyId ?? null,
  });

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_REPORT_STATUS_CHANGED",
    resourceType: "reports",
    resourceId: idCheck.id,
    metadata: { from_status: fromStatus, to_status: toStatus },
  });

  return apiSuccess(
    { id: idCheck.id, fromStatus, toStatus },
    { requestId: auth.requestId },
  );
}
