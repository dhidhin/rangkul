import {
  mapPostgresError,
  parseJsonBody,
  parsePaginationParams,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createUserSchema } from "@/lib/validations/admin";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const parsedQuery = parsePaginationParams(request.url);
  if (!parsedQuery.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Parameter paginasi tidak valid.",
      400,
      parsedQuery.error.flatten(),
      auth.requestId,
    );
  }

  const { page, limit, search } = parsedQuery.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = auth.supabase
    .from("profiles")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.ilike("full_name", `%${search}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat daftar akun pengguna.",
    );
  }

  return apiSuccess(data ?? [], {
    requestId: auth.requestId,
    pagination: { page, limit, total: count ?? 0 },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request, createUserSchema, auth.requestId);
  if (!body.ok) return body.response;

  const adminClient = createSupabaseAdminClient();
  const { data: authCreated, error: authError } =
    await adminClient.auth.admin.createUser({
      email: body.data.email,
      password: body.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: body.data.full_name,
      },
    });

  if (authError || !authCreated.user) {
    return apiError(
      "USER_CREATE_FAILED",
      authError?.message ?? "Gagal membuat akun autentikasi pengguna.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .insert({
      id: authCreated.user.id,
      role: body.data.role,
      full_name: body.data.full_name,
      phone_e164: body.data.phone_e164 ?? null,
      is_active: body.data.is_active,
    })
    .select("*")
    .single();

  if (profileError) {
    // Compensating rollback so orphaned auth users are not left without profiles.
    await adminClient.auth.admin.deleteUser(authCreated.user.id);
    return mapPostgresError(
      profileError,
      auth.requestId,
      "Gagal menyimpan profil pengguna baru.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_USER_CREATED",
    resourceType: "profiles",
    resourceId: profile.id as string,
    metadata: { role: profile.role, is_active: profile.is_active },
  });

  return apiSuccess(profile, { status: 201, requestId: auth.requestId });
}
