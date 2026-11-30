import {
  mapPostgresError,
  parseJsonBody,
  validateUuidParam,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { encryptField, FieldEncryptionError } from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { updateStudentSchema } from "@/lib/validations/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(request, updateStudentSchema, auth.requestId);
  if (!body.ok) return body.response;

  const updatePayload: Record<string, unknown> = {};
  if (body.data.nisn !== undefined) updatePayload.nisn = body.data.nisn;
  if (body.data.class_id !== undefined) updatePayload.class_id = body.data.class_id;
  if (body.data.profile_id !== undefined)
    updatePayload.profile_id = body.data.profile_id;
  if (body.data.is_active !== undefined)
    updatePayload.is_active = body.data.is_active;

  if (body.data.guardian_phone !== undefined) {
    if (body.data.guardian_phone === null) {
      updatePayload.guardian_phone_encrypted = null;
      updatePayload.encryption_key_id = null;
    } else {
      try {
        const enc = encryptField(body.data.guardian_phone);
        updatePayload.guardian_phone_encrypted = enc.ciphertext;
        updatePayload.encryption_key_id = enc.keyId;
      } catch (err) {
        if (err instanceof FieldEncryptionError) {
          return apiError(
            "ENCRYPTION_UNAVAILABLE",
            "Konfigurasi enkripsi server belum tersedia untuk memperbarui nomor wali.",
            503,
            undefined,
            auth.requestId,
          );
        }
        throw err;
      }
    }
  }

  const { data, error } = await auth.supabase
    .from("students")
    .update(updatePayload)
    .eq("id", idCheck.id)
    .select("id, profile_id, class_id, nisn, is_active, created_at, updated_at")
    .maybeSingle();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memperbarui data siswa.",
    );
  }
  if (!data) {
    return apiError(
      "NOT_FOUND",
      "Siswa tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_STUDENT_UPDATED",
    resourceType: "students",
    resourceId: idCheck.id,
    metadata: { updatedFields: Object.keys(updatePayload) },
  });

  return apiSuccess(data, { requestId: auth.requestId });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const { data, error } = await auth.supabase
    .from("students")
    .delete()
    .eq("id", idCheck.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menghapus data siswa.",
    );
  }
  if (!data) {
    return apiError(
      "NOT_FOUND",
      "Siswa tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_STUDENT_DELETED",
    resourceType: "students",
    resourceId: idCheck.id,
  });

  return apiSuccess({ deleted: true, id: idCheck.id }, { requestId: auth.requestId });
}
