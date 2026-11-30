import { mapPostgresError, parseJsonBody } from "@/lib/api/admin-helpers";
import { apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { updateSettingSchema } from "@/lib/validations/admin";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("system_settings")
    .select("id, key, value, description, updated_at")
    .eq("is_sensitive", false)
    .order("key", { ascending: true });

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat pengaturan sistem.",
    );
  }

  return apiSuccess(data ?? [], { requestId: auth.requestId });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request, updateSettingSchema, auth.requestId);
  if (!body.ok) return body.response;

  const { data, error } = await auth.supabase
    .from("system_settings")
    .upsert(
      {
        key: body.data.key,
        value: body.data.value,
        description:
          body.data.description ?? `Pengaturan sistem: ${body.data.key}`,
        is_sensitive: false,
        updated_by_profile_id: auth.user.id,
      },
      { onConflict: "key" },
    )
    .select("id, key, value, description, updated_at")
    .single();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menyimpan pengaturan sistem.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_SETTING_UPDATED",
    resourceType: "system_settings",
    resourceId: data.id as string,
    metadata: { key: data.key },
  });

  return apiSuccess(data, { requestId: auth.requestId });
}
