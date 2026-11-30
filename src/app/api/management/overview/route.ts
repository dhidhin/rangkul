import { requireApiAuth } from "@/lib/auth/session";
import { apiError, apiSuccess } from "@/lib/api/response";
import { parseManagementRange } from "@/lib/management/query";
import { fetchManagementOverview } from "@/lib/management/rpc";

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
    const overview = await fetchManagementOverview(
      auth.supabase,
      parsed.data.from,
      parsed.data.to,
    );
    return apiSuccess(
      {
        overview,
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
      err instanceof Error ? err.message : "Gagal memuat ringkasan manajemen.",
      500,
      undefined,
      auth.requestId,
    );
  }
}
