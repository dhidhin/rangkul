import {
  mapPostgresError,
  parseJsonBody,
  validateUuidParam,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { updateUserSchema } from "@/lib/validations/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(request, updateUserSchema, auth.requestId);
  if (!body.ok) return body.response;

  // Prevent an admin from locking themselves out or demoting their active account.
  if (idCheck.id === auth.user.id) {
    if (
      (body.data.role !== undefined && body.data.role !== "admin") ||
      body.data.is_active === false
    ) {
      return apiError(
        "SELF_LOCKOUT_PREVENTED",
        "Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri.",
        400,
        undefined,
        auth.requestId,
      );
    }
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update(body.data)
    .eq("id", idCheck.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memperbarui akun pengguna.",
    );
  }
  if (!data) {
    return apiError(
      "NOT_FOUND",
      "Akun pengguna tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_USER_UPDATED",
    resourceType: "profiles",
    resourceId: idCheck.id,
    metadata: {
      updatedFields: Object.keys(body.data),
      newRole: data.role,
      isActive: data.is_active,
    },
  });

  return apiSuccess(data, { requestId: auth.requestId });
}
