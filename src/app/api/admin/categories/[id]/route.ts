import {
  mapPostgresError,
  parseJsonBody,
  validateUuidParam,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { updateCategorySchema } from "@/lib/validations/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(
    request,
    updateCategorySchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data, error } = await auth.supabase
    .from("categories")
    .update(body.data)
    .eq("id", idCheck.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memperbarui kategori.",
    );
  }
  if (!data) {
    return apiError(
      "NOT_FOUND",
      "Kategori tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_CATEGORY_UPDATED",
    resourceType: "categories",
    resourceId: idCheck.id,
    metadata: { updatedFields: Object.keys(body.data) },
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
    .from("categories")
    .delete()
    .eq("id", idCheck.id)
    .select("id, slug")
    .maybeSingle();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menghapus kategori.",
    );
  }
  if (!data) {
    return apiError(
      "NOT_FOUND",
      "Kategori tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_CATEGORY_DELETED",
    resourceType: "categories",
    resourceId: idCheck.id,
    metadata: { slug: data.slug },
  });

  return apiSuccess({ deleted: true, id: idCheck.id }, { requestId: auth.requestId });
}
