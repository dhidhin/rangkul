import {
  mapPostgresError,
  parseJsonBody,
  parsePaginationParams,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { createClassSchema } from "@/lib/validations/admin";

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
    .from("classes")
    .select("*", { count: "exact" })
    .order("grade_level", { ascending: true })
    .order("code", { ascending: true })
    .range(from, to);

  if (search) {
    query = query.or(`code.ilike.%${search}%,name.ilike.%${search}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat daftar kelas.",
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

  const body = await parseJsonBody(request, createClassSchema, auth.requestId);
  if (!body.ok) return body.response;

  const { data, error } = await auth.supabase
    .from("classes")
    .insert(body.data)
    .select("*")
    .single();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menambahkan data kelas.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_CLASS_CREATED",
    resourceType: "classes",
    resourceId: data.id as string,
    metadata: { code: data.code, grade_level: data.grade_level },
  });

  return apiSuccess(data, { status: 201, requestId: auth.requestId });
}
