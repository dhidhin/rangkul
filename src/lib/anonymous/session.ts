import "server-only";

import type { NextResponse } from "next/server";
import {
  ANONYMOUS_SESSION_COOKIE_NAME,
  ANONYMOUS_SESSION_TTL_SECONDS,
} from "@/lib/crypto/anonymous-token";
import {
  evaluateAnonymousSessionGuard,
  type AnonymousGuardResult,
} from "@/lib/anonymous/guard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function getAnonymousCryptoSecrets(): {
  pepper: string;
  sessionSecret: string;
} {
  const pepper = process.env.ANONYMOUS_TOKEN_PEPPER;
  const sessionSecret = process.env.ANONYMOUS_SESSION_SECRET;
  if (!pepper || pepper.length < 32 || !sessionSecret || sessionSecret.length < 32) {
    throw new Error(
      "ANONYMOUS_TOKEN_PEPPER dan ANONYMOUS_SESSION_SECRET wajib dikonfigurasi (minimal 32 karakter).",
    );
  }
  return { pepper, sessionSecret };
}

export function attachAnonymousSessionCookie(
  response: NextResponse,
  token: string,
): void {
  response.cookies.set({
    name: ANONYMOUS_SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/anonymous",
    maxAge: ANONYMOUS_SESSION_TTL_SECONDS,
  });
}

export function clearAnonymousSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: ANONYMOUS_SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/anonymous",
    maxAge: 0,
  });
}

export async function requireAnonymousSession(
  request: Request,
  options?: { checkCsrf?: boolean },
): Promise<AnonymousGuardResult> {
  const { sessionSecret } = getAnonymousCryptoSecrets();
  const admin = createSupabaseAdminClient();

  const result = await evaluateAnonymousSessionGuard(request, {
    sessionSecret,
    checkCsrf: options?.checkCsrf,
    loadAccessRecord: async (reportId) => {
      const { data, error } = await admin
        .from("anonymous_access")
        .select(
          "report_id, token_version, expires_at, revoked_at, locked_until",
        )
        .eq("report_id", reportId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return {
        reportId: data.report_id as string,
        tokenVersion: Number(data.token_version),
        expiresAt: new Date(data.expires_at as string),
        revokedAt: data.revoked_at ? new Date(data.revoked_at as string) : null,
        lockedUntil: data.locked_until
          ? new Date(data.locked_until as string)
          : null,
      };
    },
  });

  if (result.ok) {
    // Update last_accessed_at without recording any client IP or User-Agent.
    await admin
      .from("anonymous_access")
      .update({ last_accessed_at: new Date().toISOString() })
      .eq("report_id", result.reportId);
  }

  return result;
}
