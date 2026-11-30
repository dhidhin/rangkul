import {
  mapPostgresError,
  parsePaginationParams,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";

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

  const { searchParams } = new URL(request.url);
  const actionFilter = searchParams.get("action")?.trim() ?? "";

  const { page, limit } = parsedQuery.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = auth.supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat audit log teknis.",
    );
  }

  return apiSuccess(data ?? [], {
    requestId: auth.requestId,
    pagination: { page, limit, total: count ?? 0 },
  });
}
