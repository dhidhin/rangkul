import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/admin-helpers";
import {
  attachAnonymousSessionCookie,
  getAnonymousCryptoSecrets,
} from "@/lib/anonymous/session";
import {
  calculateLockout,
  createAnonymousSessionToken,
  evaluateAnonymousAccessState,
  generateAccessToken,
  generateRecoveryCode,
  hashAnonymousSecret,
  normalizeRecoveryCode,
  verifyAnonymousSecret,
} from "@/lib/crypto/anonymous-token";
import { writeAuditLog } from "@/lib/security/audit";
import { verifyOriginHeader } from "@/lib/security/csrf";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { anonymousRecoverSchema } from "@/lib/validations/report";

const UNIFORM_RECOVER_ERROR =
  "Nomor laporan atau kode pemulihan tidak valid, kedaluwarsa, atau terkunci sementara.";

export async function POST(request: Request) {
  const requestId = createRequestId();
  const allowedOrigin =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  if (!verifyOriginHeader(request, allowedOrigin)) {
    return apiError(
      "CSRF_ORIGIN_MISMATCH",
      "Permintaan ditolak: sumber asal tidak sesuai.",
      403,
      undefined,
      requestId,
    );
  }

  const parsed = await parseJsonBody(
    request,
    anonymousRecoverSchema,
    requestId,
  );
  if (!parsed.ok) return parsed.response;

  const rateCheck = await getRateLimiter().consume(
    `recover:${parsed.data.report_number}`,
    "ANON_AUTH_ATTEMPT",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak percobaan pemulihan. Silakan coba lagi nanti.",
      429,
      undefined,
      requestId,
    );
  }

  const { pepper, sessionSecret } = getAnonymousCryptoSecrets();
  const admin = createSupabaseAdminClient();

  const { data: report } = await admin
    .from("reports")
    .select(
      "id, report_number, is_anonymous, anonymous_access(id, recovery_code_hash, token_version, failed_attempts, locked_until, expires_at, revoked_at)",
    )
    .eq("report_number", parsed.data.report_number)
    .eq("is_anonymous", true)
    .maybeSingle();

  const accessRaw = report?.anonymous_access;
  const access = Array.isArray(accessRaw) ? accessRaw[0] : accessRaw;

  if (!report || !access) {
    return apiError(
      "INVALID_RECOVERY_CREDENTIALS",
      UNIFORM_RECOVER_ERROR,
      401,
      undefined,
      requestId,
    );
  }

  const accessState = evaluateAnonymousAccessState({
    expiresAt: new Date(access.expires_at as string),
    revokedAt: access.revoked_at ? new Date(access.revoked_at as string) : null,
    lockedUntil: access.locked_until
      ? new Date(access.locked_until as string)
      : null,
  });

  if (!accessState.allowed) {
    return apiError(
      "INVALID_RECOVERY_CREDENTIALS",
      UNIFORM_RECOVER_ERROR,
      401,
      undefined,
      requestId,
    );
  }

  const normalizedCode = normalizeRecoveryCode(parsed.data.recovery_code);
  const isMatch = verifyAnonymousSecret(
    normalizedCode,
    access.recovery_code_hash as string,
    pepper,
  );

  if (!isMatch) {
    const lockout = calculateLockout(Number(access.failed_attempts ?? 0));
    await admin
      .from("anonymous_access")
      .update({
        failed_attempts: lockout.nextFailedAttempts,
        locked_until: lockout.lockedUntil
          ? lockout.lockedUntil.toISOString()
          : null,
      })
      .eq("id", access.id as string);

    return apiError(
      "INVALID_RECOVERY_CREDENTIALS",
      UNIFORM_RECOVER_ERROR,
      401,
      undefined,
      requestId,
    );
  }

  const newAccessToken = generateAccessToken();
  const newRecoveryCode = generateRecoveryCode();
  const nextVersion = Number(access.token_version) + 1;

  const { error: updateError } = await admin
    .from("anonymous_access")
    .update({
      token_hash: hashAnonymousSecret(newAccessToken, pepper),
      recovery_code_hash: hashAnonymousSecret(
        normalizeRecoveryCode(newRecoveryCode),
        pepper,
      ),
      token_version: nextVersion,
      failed_attempts: 0,
      locked_until: null,
      last_accessed_at: new Date().toISOString(),
    })
    .eq("id", access.id as string);

  if (updateError) {
    return apiError(
      "RECOVERY_UPDATE_FAILED",
      "Gagal memperbarui token akses.",
      500,
      undefined,
      requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: null,
    actorRole: null,
    action: "ANONYMOUS_TOKEN_ROTATED",
    resourceType: "anonymous_access",
    resourceId: report.id as string,
    metadata: { token_version: nextVersion },
  });

  const sessionToken = createAnonymousSessionToken(
    { reportId: report.id as string, tokenVersion: nextVersion },
    sessionSecret,
  );

  const response = apiSuccess(
    {
      reportNumber: report.report_number as string,
      accessToken: newAccessToken,
      recoveryCode: newRecoveryCode,
      expiresAt: access.expires_at as string,
    },
    { requestId },
  );
  attachAnonymousSessionCookie(response, sessionToken);
  return response;
}
