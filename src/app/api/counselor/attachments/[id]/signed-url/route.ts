import { validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { writeAuditLog } from "@/lib/security/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const SIGNED_URL_EXPIRES_SECONDS = 60;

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

  const { data: attachment, error } = await auth.supabase
    .from("report_attachments")
    .select(
      "id, report_id, storage_bucket, storage_object_path, scan_status, mime_type",
    )
    .eq("id", idCheck.id)
    .maybeSingle();

  if (error || !attachment) {
    return apiError(
      "ATTACHMENT_NOT_FOUND",
      "Lampiran bukti tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  // Fail-closed: NEVER issue signed URLs unless malware scan status is 'clean'.
  if (attachment.scan_status !== "clean") {
    return apiError(
      "ATTACHMENT_NOT_CLEAN",
      `File bukti belum lolos pemindaian keamanan (status: ${String(attachment.scan_status)}).`,
      409,
      undefined,
      auth.requestId,
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: signed, error: signedErr } = await admin.storage
    .from(attachment.storage_bucket as string)
    .createSignedUrl(
      attachment.storage_object_path as string,
      SIGNED_URL_EXPIRES_SECONDS,
    );

  if (signedErr || !signed?.signedUrl) {
    return apiError(
      "SIGNED_URL_FAILED",
      "Gagal menerbitkan tautan akses sementara untuk file bukti.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ATTACHMENT_SIGNED_URL_ISSUED",
    resourceType: "report_attachments",
    resourceId: attachment.id as string,
    metadata: {
      report_id: attachment.report_id,
      expires_in_seconds: SIGNED_URL_EXPIRES_SECONDS,
    },
  });

  return apiSuccess(
    {
      signedUrl: signed.signedUrl,
      expiresInSeconds: SIGNED_URL_EXPIRES_SECONDS,
    },
    { requestId: auth.requestId },
  );
}
