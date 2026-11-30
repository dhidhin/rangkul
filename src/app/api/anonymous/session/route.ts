import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/admin-helpers";
import {
  attachAnonymousSessionCookie,
  clearAnonymousSessionCookie,
  getAnonymousCryptoSecrets,
} from "@/lib/anonymous/session";
import {
  calculateLockout,
  createAnonymousSessionToken,
  evaluateAnonymousAccessState,
  verifyAnonymousSecret,
} from "@/lib/crypto/anonymous-token";
import { verifyOriginHeader } from "@/lib/security/csrf";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { anonymousSessionLoginSchema } from "@/lib/validations/report";

const UNIFORM_AUTH_ERROR =
  "Nomor laporan atau token akses tidak valid, kedaluwarsa, atau terkunci sementara.";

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
    anonymousSessionLoginSchema,
    requestId,
  );
  if (!parsed.ok) return parsed.response;

  const rateCheck = await getRateLimiter().consume(
    parsed.data.report_number,
    "ANON_AUTH_ATTEMPT",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak percobaan masuk untuk nomor laporan ini. Silakan coba lagi nanti.",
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
      "id, report_number, is_anonymous, anonymous_access(id, token_hash, token_version, failed_attempts, locked_until, expires_at, revoked_at)",
    )
    .eq("report_number", parsed.data.report_number)
    .eq("is_anonymous", true)
    .maybeSingle();

  const accessRaw = report?.anonymous_access;
  const access = Array.isArray(accessRaw) ? accessRaw[0] : accessRaw;

  if (!report || !access) {
    return apiError(
      "INVALID_ANON_CREDENTIALS",
      UNIFORM_AUTH_ERROR,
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
      "INVALID_ANON_CREDENTIALS",
      UNIFORM_AUTH_ERROR,
      401,
      undefined,
      requestId,
    );
  }

  const isMatch = verifyAnonymousSecret(
    parsed.data.access_token,
    access.token_hash as string,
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
      "INVALID_ANON_CREDENTIALS",
      UNIFORM_AUTH_ERROR,
      401,
      undefined,
      requestId,
    );
  }

  await admin
    .from("anonymous_access")
    .update({
      failed_attempts: 0,
      locked_until: null,
      last_accessed_at: new Date().toISOString(),
    })
    .eq("id", access.id as string);

  const sessionToken = createAnonymousSessionToken(
    {
      reportId: report.id as string,
      tokenVersion: Number(access.token_version),
    },
    sessionSecret,
  );

  const response = apiSuccess(
    {
      authenticated: true,
      reportNumber: report.report_number as string,
      expiresAt: access.expires_at as string,
    },
    { requestId },
  );
  attachAnonymousSessionCookie(response, sessionToken);
  return response;
}

export async function DELETE(request: Request) {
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

  const response = apiSuccess({ closed: true }, { requestId });
  clearAnonymousSessionCookie(response);
  return response;
}
