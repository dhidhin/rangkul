import { apiError, createRequestId } from "@/lib/api/response";
import { verifyOriginHeader } from "@/lib/security/csrf";
import type { UserRole } from "@/types/domain";
import type { NextResponse } from "next/server";

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  role: UserRole;
  fullName: string;
  phoneE164: string | null;
  isActive: boolean;
}

export type ApiGuardResult =
  | {
      ok: true;
      user: AuthenticatedUser;
      requestId: string;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Pure authorization & CSRF verification helper used by API Route Handlers and tests.
 */
export async function evaluateApiAuth(
  request: Request,
  options: {
    allowedRoles: readonly UserRole[];
    checkCsrf?: boolean;
    allowedOrigin?: string;
    resolveUser: () => Promise<AuthenticatedUser | null>;
  },
): Promise<ApiGuardResult> {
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
          "Permintaan ditolak: sumber asal (Origin) tidak sesuai.",
          403,
          undefined,
          requestId,
        ),
      };
    }
  }

  const user = await options.resolveUser();
  if (!user || !user.isActive) {
    return {
      ok: false,
      response: apiError(
        "UNAUTHENTICATED",
        "Sesi login tidak valid atau akun belum aktif.",
        401,
        undefined,
        requestId,
      ),
    };
  }

  if (!options.allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        "Anda tidak memiliki hak akses untuk melakukan operasi ini.",
        403,
        undefined,
        requestId,
      ),
    };
  }

  return {
    ok: true,
    user,
    requestId,
  };
}
