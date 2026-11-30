import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { encryptField } from "@/lib/crypto/field-encryption";
import { enqueueCriticalEscalationNotification } from "@/lib/notifications/outbox";
import { writeAuditLog } from "@/lib/security/audit";
import { updateReportUrgencySchema } from "@/lib/validations/counselor";
import type { UrgencyLevel } from "@/types/domain";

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
    updateReportUrgencySchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data: current, error: loadErr } = await auth.supabase
    .from("reports")
    .select("id, report_number, status, urgency, is_emergency, categories(name)")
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

  const fromUrgency = current.urgency as UrgencyLevel;
  const toUrgency = body.data.urgency;
  if (fromUrgency === toUrgency) {
    return apiError(
      "SAME_URGENCY",
      "Tingkat urgensi baru harus berbeda dari nilai saat ini.",
      422,
      undefined,
      auth.requestId,
    );
  }

  const { error: updateErr } = await auth.supabase
    .from("reports")
    .update({
      urgency: toUrgency,
      is_emergency: toUrgency === "critical" ? true : Boolean(current.is_emergency),
    })
    .eq("id", idCheck.id);

  if (updateErr) {
    return apiError(
      "URGENCY_UPDATE_FAILED",
      "Gagal memperbarui tingkat urgensi kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const reasonEnc = encryptField(body.data.reason);
  await auth.supabase.from("case_status_history").insert({
    report_id: idCheck.id,
    from_status: current.status,
    to_status: current.status,
    from_urgency: fromUrgency,
    to_urgency: toUrgency,
    changed_by_profile_id: auth.user.id,
    reason_encrypted: reasonEnc.ciphertext,
    encryption_key_id: reasonEnc.keyId,
  });

  if (toUrgency === "critical") {
    const cat = current.categories as unknown as { name: string } | null;
    await enqueueCriticalEscalationNotification({
      reportId: idCheck.id,
      reportNumber: current.report_number as string,
      categoryName: cat?.name ?? "Kasus Darurat",
    });
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_REPORT_URGENCY_CHANGED",
    resourceType: "reports",
    resourceId: idCheck.id,
    metadata: { from_urgency: fromUrgency, to_urgency: toUrgency },
  });

  return apiSuccess(
    { id: idCheck.id, fromUrgency, toUrgency },
    { requestId: auth.requestId },
  );
}
