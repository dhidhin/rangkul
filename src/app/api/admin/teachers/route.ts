import {
  mapPostgresError,
  parseJsonBody,
  parsePaginationParams,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { createTeacherSchema } from "@/lib/validations/admin";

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
    .from("teachers")
    .select("*, profiles(id, full_name, role, is_active)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.or(`nip.ilike.%${search}%,specialization.ilike.%${search}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat daftar guru.",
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

  const body = await parseJsonBody(request, createTeacherSchema, auth.requestId);
  if (!body.ok) return body.response;

  const { data, error } = await auth.supabase
    .from("teachers")
    .insert({
      profile_id: body.data.profile_id,
      nip: body.data.nip ?? null,
      specialization: body.data.specialization ?? null,
      whatsapp_phone_e164: body.data.whatsapp_phone_e164 ?? null,
      is_counselor: body.data.is_counselor,
      is_on_duty: body.data.is_on_duty,
      is_active: body.data.is_active,
    })
    .select("*, profiles(id, full_name, role, is_active)")
    .single();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menambahkan data guru.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_TEACHER_CREATED",
    resourceType: "teachers",
    resourceId: data.id as string,
    metadata: {
      is_counselor: data.is_counselor,
      is_on_duty: data.is_on_duty,
    },
  });

  return apiSuccess(data, { status: 201, requestId: auth.requestId });
}
