import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import {
  encryptField,
  encryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { updateCounselingSessionSchema } from "@/lib/validations/counselor";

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
    updateCounselingSessionSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const updatePayload: Record<string, unknown> = {};
  if (body.data.status !== undefined) updatePayload.status = body.data.status;
  if (body.data.mode !== undefined) updatePayload.mode = body.data.mode;
  if (body.data.scheduled_start_at !== undefined) {
    updatePayload.scheduled_start_at = new Date(
      body.data.scheduled_start_at,
    ).toISOString();
  }
  if (body.data.scheduled_end_at !== undefined) {
    updatePayload.scheduled_end_at = new Date(
      body.data.scheduled_end_at,
    ).toISOString();
  }
  if (body.data.location_or_link !== undefined) {
    const enc = encryptField(body.data.location_or_link);
    updatePayload.location_or_link_encrypted = enc.ciphertext;
    updatePayload.encryption_key_id = enc.keyId;
  }
  if (body.data.topic !== undefined) {
    const enc = encryptOptionalField(body.data.topic);
    updatePayload.topic_encrypted = enc?.ciphertext ?? null;
  }

  const { data, error } = await auth.supabase
    .from("counseling_sessions")
    .update(updatePayload)
    .eq("id", idCheck.id)
    .select("id, status, mode, scheduled_start_at, scheduled_end_at")
    .maybeSingle();

  if (error) {
    return apiError(
      "SESSION_UPDATE_FAILED",
      "Gagal memperbarui jadwal sesi konseling.",
      500,
      undefined,
      auth.requestId,
    );
  }
  if (!data) {
    return apiError(
      "SESSION_NOT_FOUND",
      "Sesi konseling tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_SESSION_UPDATED",
    resourceType: "counseling_sessions",
    resourceId: idCheck.id,
    metadata: { updatedFields: Object.keys(updatePayload) },
  });

  return apiSuccess(data, { requestId: auth.requestId });
}
