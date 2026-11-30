import { validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { uploadValidatedEvidenceFile } from "@/lib/storage/evidence-upload";
import { assertStudentOwnsReport } from "@/lib/student/ownership";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const owns = await assertStudentOwnsReport(
    auth.supabase,
    idCheck.id,
    auth.user.id,
  );
  if (!owns) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const rateCheck = await getRateLimiter().consume(
    `upload:${idCheck.id}`,
    "FILE_UPLOAD",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Batas unggah bukti tercapai sementara.",
      429,
      undefined,
      auth.requestId,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError(
      "INVALID_FORM_DATA",
      "Permintaan unggah bukti harus berupa multipart/form-data.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError(
      "FILE_REQUIRED",
      "File bukti wajib disertakan.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const uploaded = await uploadValidatedEvidenceFile({
    reportId: idCheck.id,
    uploadedByProfileId: auth.user.id,
    file,
    requestId: auth.requestId,
  });

  if (!uploaded.ok) {
    return uploaded.response;
  }

  return apiSuccess(uploaded.attachment, {
    status: 201,
    requestId: auth.requestId,
  });
}
