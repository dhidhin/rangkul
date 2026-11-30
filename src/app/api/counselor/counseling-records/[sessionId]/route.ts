import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import {
  decryptField,
  decryptOptionalField,
  encryptField,
  encryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { upsertCounselingRecordSchema } from "@/lib/validations/counselor";

async function assertSessionOwnership(
  supabase: NonNullable<
    Extract<Awaited<ReturnType<typeof requireApiAuth>>, { ok: true }>["supabase"]
  >,
  sessionId: string,
  teacherId: string,
  requestId: string,
) {
  const { data: session, error } = await supabase
    .from("counseling_sessions")
    .select("id, counselor_teacher_id")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !session) {
    return {
      ok: false as const,
      response: apiError(
        "SESSION_NOT_FOUND",
        "Sesi konseling tidak ditemukan.",
        404,
        undefined,
        requestId,
      ),
    };
  }

  // Strict per-counselor privacy boundary for counseling_records.
  if (session.counselor_teacher_id !== teacherId) {
    return {
      ok: false as const,
      response: apiError(
        "COUNSELING_RECORD_FORBIDDEN",
        "Catatan konseling privat hanya dapat diakses oleh Guru BK pemilik sesi.",
        403,
        undefined,
        requestId,
      ),
    };
  }

  return { ok: true as const };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { sessionId } = await context.params;
  const idCheck = validateUuidParam(sessionId, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const ownerCheck = await assertSessionOwnership(
    auth.supabase,
    idCheck.id,
    ctx.teacherId,
    auth.requestId,
  );
  if (!ownerCheck.ok) return ownerCheck.response;

  const { data: record, error } = await auth.supabase
    .from("counseling_records")
    .select(
      "id, session_id, assessment_encrypted, summary_encrypted, follow_up_plan_encrypted, risk_level, created_at, updated_at",
    )
    .eq("session_id", idCheck.id)
    .maybeSingle();

  if (error) {
    return apiError(
      "RECORD_LOAD_FAILED",
      "Gagal memuat rekam konseling privat.",
      500,
      undefined,
      auth.requestId,
    );
  }

  if (!record) {
    return apiSuccess(null, { requestId: auth.requestId });
  }

  return apiSuccess(
    {
      id: record.id as string,
      sessionId: record.session_id as string,
      assessment: decryptField(record.assessment_encrypted as string),
      summary: decryptField(record.summary_encrypted as string),
      followUpPlan: decryptOptionalField(
        record.follow_up_plan_encrypted as string | null,
      ),
      riskLevel: record.risk_level as string,
      createdAt: record.created_at as string,
      updatedAt: record.updated_at as string,
    },
    { requestId: auth.requestId },
  );
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { sessionId } = await context.params;
  const idCheck = validateUuidParam(sessionId, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const ownerCheck = await assertSessionOwnership(
    auth.supabase,
    idCheck.id,
    ctx.teacherId,
    auth.requestId,
  );
  if (!ownerCheck.ok) return ownerCheck.response;

  const body = await parseJsonBody(
    request,
    upsertCounselingRecordSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const assessmentEnc = encryptField(body.data.assessment);
  const summaryEnc = encryptField(body.data.summary);
  const planEnc = encryptOptionalField(body.data.follow_up_plan);

  const { data: saved, error } = await auth.supabase
    .from("counseling_records")
    .upsert(
      {
        session_id: idCheck.id,
        counselor_teacher_id: ctx.teacherId,
        assessment_encrypted: assessmentEnc.ciphertext,
        summary_encrypted: summaryEnc.ciphertext,
        follow_up_plan_encrypted: planEnc?.ciphertext ?? null,
        risk_level: body.data.risk_level,
        encryption_key_id: assessmentEnc.keyId,
      },
      { onConflict: "session_id" },
    )
    .select("id, session_id, risk_level, updated_at")
    .single();

  if (error || !saved) {
    return apiError(
      "RECORD_SAVE_FAILED",
      "Gagal menyimpan rekam konseling privat.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_PRIVATE_RECORD_SAVED",
    resourceType: "counseling_records",
    resourceId: saved.id as string,
    metadata: { session_id: idCheck.id, risk_level: saved.risk_level },
  });

  return apiSuccess(
    {
      id: saved.id as string,
      sessionId: saved.session_id as string,
      assessment: body.data.assessment,
      summary: body.data.summary,
      followUpPlan: body.data.follow_up_plan ?? null,
      riskLevel: saved.risk_level as string,
      updatedAt: saved.updated_at as string,
    },
    { requestId: auth.requestId },
  );
}
