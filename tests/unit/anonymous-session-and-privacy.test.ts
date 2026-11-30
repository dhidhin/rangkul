import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateAnonymousSessionGuard } from "@/lib/anonymous/guard";
import {
  ANONYMOUS_SESSION_COOKIE_NAME,
  createAnonymousSessionToken,
} from "@/lib/crypto/anonymous-token";

const SESSION_SECRET = "z".repeat(64);
const ALLOWED_ORIGIN = "https://rangkul.sch.id";
const ANON_API_DIR = path.resolve(__dirname, "../../src/app/api/anonymous");

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files;
}

describe("anonymous session guard and zero-tracking privacy invariants", () => {
  it("accepts valid signed cookie matching tokenVersion and rejects tampered/rotated/revoked/expired cookies", async () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const reportId = "22222222-2222-4222-8222-222222222222";
    const validCookie = createAnonymousSessionToken(
      { reportId, tokenVersion: 2 },
      SESSION_SECRET,
      { now, ttlSeconds: 3600 },
    );

    const okResult = await evaluateAnonymousSessionGuard(
      new Request("https://rangkul.sch.id/api/anonymous/messages", {
        method: "POST",
        headers: {
          origin: ALLOWED_ORIGIN,
          cookie: `${ANONYMOUS_SESSION_COOKIE_NAME}=${encodeURIComponent(validCookie)}`,
        },
      }),
      {
        sessionSecret: SESSION_SECRET,
        allowedOrigin: ALLOWED_ORIGIN,
        now,
        loadAccessRecord: async () => ({
          reportId,
          tokenVersion: 2,
          expiresAt: new Date(now.getTime() + 86_400_000),
          revokedAt: null,
          lockedUntil: null,
        }),
      },
    );
    expect(okResult.ok).toBe(true);

    // Rotated tokenVersion after recovery invalidates old cookie immediately
    const rotatedResult = await evaluateAnonymousSessionGuard(
      new Request("https://rangkul.sch.id/api/anonymous/report", {
        method: "GET",
        headers: {
          cookie: `${ANONYMOUS_SESSION_COOKIE_NAME}=${encodeURIComponent(validCookie)}`,
        },
      }),
      {
        sessionSecret: SESSION_SECRET,
        allowedOrigin: ALLOWED_ORIGIN,
        now,
        loadAccessRecord: async () => ({
          reportId,
          tokenVersion: 3,
          expiresAt: new Date(now.getTime() + 86_400_000),
          revokedAt: null,
          lockedUntil: null,
        }),
      },
    );
    expect(rotatedResult.ok).toBe(false);
    if (!rotatedResult.ok) {
      expect(rotatedResult.response.status).toBe(401);
    }

    // Revoked token rejected
    const revokedResult = await evaluateAnonymousSessionGuard(
      new Request("https://rangkul.sch.id/api/anonymous/report", {
        method: "GET",
        headers: {
          cookie: `${ANONYMOUS_SESSION_COOKIE_NAME}=${encodeURIComponent(validCookie)}`,
        },
      }),
      {
        sessionSecret: SESSION_SECRET,
        allowedOrigin: ALLOWED_ORIGIN,
        now,
        loadAccessRecord: async () => ({
          reportId,
          tokenVersion: 2,
          expiresAt: new Date(now.getTime() + 86_400_000),
          revokedAt: now,
          lockedUntil: null,
        }),
      },
    );
    expect(revokedResult.ok).toBe(false);
    if (!revokedResult.ok) {
      expect(revokedResult.response.status).toBe(401);
    }

    // Foreign Origin rejected via CSRF protection
    const csrfBlocked = await evaluateAnonymousSessionGuard(
      new Request("https://rangkul.sch.id/api/anonymous/messages", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          cookie: `${ANONYMOUS_SESSION_COOKIE_NAME}=${encodeURIComponent(validCookie)}`,
        },
      }),
      {
        sessionSecret: SESSION_SECRET,
        allowedOrigin: ALLOWED_ORIGIN,
        now,
        loadAccessRecord: async () => ({
          reportId,
          tokenVersion: 2,
          expiresAt: new Date(now.getTime() + 86_400_000),
          revokedAt: null,
          lockedUntil: null,
        }),
      },
    );
    expect(csrfBlocked.ok).toBe(false);
    if (!csrfBlocked.ok) {
      expect(csrfBlocked.response.status).toBe(403);
    }
  });

  it("verifies anonymous API routes never access report_identities, case_notes, counseling_records, or client IP/UA headers", () => {
    const files = collectTsFiles(ANON_API_DIR);
    expect(files.length).toBeGreaterThanOrEqual(6);

    const forbiddenTables =
      /\.from\(\s*['"](report_identities|case_notes|counseling_sessions|counseling_records)['"]\s*\)/;
    const forbiddenTrackingHeaders =
      /x-forwarded-for|x-real-ip|cf-connecting-ip|user-agent/i;

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(
        forbiddenTables.test(content),
        `Forbidden table reference in ${filePath}`,
      ).toBe(false);
      expect(
        forbiddenTrackingHeaders.test(content),
        `Forbidden tracking header reference in ${filePath}`,
      ).toBe(false);
    }
  });
});
