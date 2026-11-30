import { apiError, createRequestId } from "@/lib/api/response";
import {
  ANONYMOUS_SESSION_COOKIE_NAME,
  evaluateAnonymousAccessState,
  verifyAnonymousSessionToken,
} from "@/lib/crypto/anonymous-token";
import { verifyOriginHeader } from "@/lib/security/csrf";
import type { NextResponse } from "next/server";

export interface AnonymousAccessRecord {
  reportId: string;
  tokenVersion: number;
  expiresAt: Date;
  revokedAt: Date | null;
  lockedUntil: Date | null;
}

export type AnonymousGuardResult =
  | {
      ok: true;
      reportId: string;
      tokenVersion: number;
      requestId: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export function extractCookieValue(
  cookieHeader: string | null,
  cookieName: string,
): string | null {
  if (!cookieHeader) {
    return null;
  }
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === cookieName) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1));
    }
  }
  return null;
}

export async function evaluateAnonymousSessionGuard(
  request: Request,
  options: {
    sessionSecret: string;
    checkCsrf?: boolean;
    allowedOrigin?: string;
    now?: Date;
    loadAccessRecord: (
      reportId: string,
    ) => Promise<AnonymousAccessRecord | null>;
  },
): Promise<AnonymousGuardResult> {
  const requestId = createRequestId();

  if (options.checkCsrf !== false) {
    const allowedOrigin =
      options.allowedOrigin ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";

    if (!verifyOriginHeader(request, allowedOrigin)) {
      return {
        ok: false,
        response: apiError(
          "CSRF_ORIGIN_MISMATCH",
          "Permintaan ditolak: sumber asal tidak sesuai.",
          403,
          undefined,
          requestId,
        ),
      };
    }
  }

  const rawCookie = extractCookieValue(
    request.headers.get("cookie"),
    ANONYMOUS_SESSION_COOKIE_NAME,
  );
  if (!rawCookie) {
    return {
      ok: false,
      response: apiError(
        "ANON_SESSION_REQUIRED",
        "Sesi pelacakan anonim belum aktif atau telah berakhir.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  const verified = verifyAnonymousSessionToken(
    rawCookie,
    options.sessionSecret,
    options.now,
  );
  if (!verified.valid) {
    return {
      ok: false,
      response: apiError(
        "ANON_SESSION_INVALID",
        "Sesi pelacakan anonim tidak valid atau telah kedaluwarsa.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  const record = await options.loadAccessRecord(verified.payload.reportId);
  if (!record) {
    return {
      ok: false,
      response: apiError(
        "ANON_SESSION_INVALID",
        "Sesi pelacakan anonim tidak valid.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  if (record.tokenVersion !== verified.payload.tokenVersion) {
    return {
      ok: false,
      response: apiError(
        "ANON_SESSION_ROTATED",
        "Kredensial laporan telah diperbarui. Silakan masuk kembali dengan token terbaru.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  const state = evaluateAnonymousAccessState(
    {
      expiresAt: record.expiresAt,
      revokedAt: record.revokedAt,
      lockedUntil: record.lockedUntil,
    },
    options.now,
  );

  if (!state.allowed) {
    return {
      ok: false,
      response: apiError(
        "ANON_ACCESS_DENIED",
        "Akses pelacakan anonim telah kedaluwarsa, dicabut, atau terkunci sementara.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  return {
    ok: true,
    reportId: record.reportId,
    tokenVersion: record.tokenVersion,
    requestId,
  };
}
