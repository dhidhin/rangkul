import { requireApiAuth } from "@/lib/auth/session";
import { apiError, apiSuccess } from "@/lib/api/response";
import { parseManagementRange } from "@/lib/management/query";
import { fetchManagementTrends } from "@/lib/management/rpc";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["management"] });
  if (!auth.ok) {
    return auth.response;
  }

  const parsed = parseManagementRange(request.url);
  if (!parsed.ok) {
    return apiError("INVALID_QUERY", parsed.message, 400, undefined, auth.requestId);
  }

  try {
    const trends = await fetchManagementTrends(
      auth.supabase,
      parsed.data.from,
      parsed.data.to,
      parsed.data.granularity,
    );
    return apiSuccess(
      {
        trends,
        granularity: parsed.data.granularity,
        range: {
          from: parsed.data.rawFrom,
          to: parsed.data.rawTo,
        },
      },
      { requestId: auth.requestId },
    );
  } catch (err) {
    return apiError(
      "MANAGEMENT_RPC_FAILED",
      err instanceof Error ? err.message : "Gagal memuat tren pengaduan.",
      500,
      undefined,
      auth.requestId,
    );
  }
}
