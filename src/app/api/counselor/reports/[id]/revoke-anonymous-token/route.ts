import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { writeAuditLog } from "@/lib/security/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { revokeAnonymousTokenSchema } from "@/lib/validations/counselor";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(
    request,
    revokeAnonymousTokenSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data: report } = await auth.supabase
    .from("reports")
    .select("id, is_anonymous")
    .eq("id", idCheck.id)
    .maybeSingle();

  if (!report) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }
  if (!report.is_anonymous) {
    return apiError(
      "NOT_ANONYMOUS_REPORT",
      "Pencabutan token hanya berlaku untuk laporan anonim.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("anonymous_access")
    .select("id, token_version, revoked_at")
    .eq("report_id", idCheck.id)
    .maybeSingle();

  if (!existing) {
    return apiError(
      "ANONYMOUS_ACCESS_NOT_FOUND",
      "Kredensial anonim tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const revokedAt = new Date().toISOString();
  const nextVersion = Number(existing.token_version) + 1;

  const { error: updateErr } = await admin
    .from("anonymous_access")
    .update({
      revoked_at: revokedAt,
      token_version: nextVersion,
    })
    .eq("id", existing.id as string);

  if (updateErr) {
    return apiError(
      "REVOKE_FAILED",
      "Gagal mencabut token akses anonim.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_ANON_TOKEN_REVOKED",
    resourceType: "anonymous_access",
    resourceId: idCheck.id,
    metadata: { reasonLength: body.data.reason.length },
  });

  return apiSuccess(
    { revoked: true, revokedAt },
    { requestId: auth.requestId },
  );
}
