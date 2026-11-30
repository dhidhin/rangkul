import { describe, expect, it } from "vitest";
import {
  calculateLockout,
  createAnonymousSessionToken,
  evaluateAnonymousAccessState,
  generateAccessToken,
  generateRecoveryCode,
  generateReportNumber,
  hashAnonymousSecret,
  normalizeRecoveryCode,
  verifyAnonymousSecret,
  verifyAnonymousSessionToken,
} from "@/lib/crypto/anonymous-token";

const TEST_PEPPER = "p".repeat(64);
const TEST_SESSION_SECRET = "s".repeat(64);

describe("anonymous-token", () => {
  it("generates unambiguous report numbers matching RNK-YYYYMM-XXXXXX", () => {
    const fixedDate = new Date("2026-11-30T10:00:00Z");
    for (let i = 0; i < 20; i += 1) {
      const num = generateReportNumber(fixedDate);
      expect(num).toMatch(/^RNK-202611-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    }
  });

  it("hashes and verifies access tokens and normalized recovery codes with timingSafeEqual", () => {
    const token = generateAccessToken();
    const recoveryCode = generateRecoveryCode();

    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(recoveryCode).toMatch(
      /^[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}$/,
    );

    const tokenHash = hashAnonymousSecret(token, TEST_PEPPER);
    const recoveryHash = hashAnonymousSecret(
      normalizeRecoveryCode(recoveryCode),
      TEST_PEPPER,
    );

    expect(tokenHash).not.toBe(token);
    expect(verifyAnonymousSecret(token, tokenHash, TEST_PEPPER)).toBe(true);
    expect(verifyAnonymousSecret(`${token}x`, tokenHash, TEST_PEPPER)).toBe(false);
    expect(verifyAnonymousSecret(token, "not-hex", TEST_PEPPER)).toBe(false);

    const messyInput = `  ${recoveryCode.toLowerCase().replaceAll("-", " ")}  `;
    expect(
      verifyAnonymousSecret(
        normalizeRecoveryCode(messyInput),
        recoveryHash,
        TEST_PEPPER,
      ),
    ).toBe(true);
  });

  it("enforces tiered lockout, expiry, and revocation", () => {
    const now = new Date("2026-11-30T12:00:00Z");

    const fourthFail = calculateLockout(3, now);
    expect(fourthFail.nextFailedAttempts).toBe(4);
    expect(fourthFail.lockedUntil).toBeNull();

    const fifthFail = calculateLockout(4, now);
    expect(fifthFail.nextFailedAttempts).toBe(5);
    expect(fifthFail.lockedUntil?.getTime()).toBe(now.getTime() + 15 * 60 * 1000);

    const tenthFail = calculateLockout(9, now);
    expect(tenthFail.nextFailedAttempts).toBe(10);
    expect(tenthFail.lockedUntil?.getTime()).toBe(now.getTime() + 60 * 60 * 1000);

    expect(
      evaluateAnonymousAccessState(
        {
          expiresAt: new Date(now.getTime() + 60_000),
          revokedAt: null,
          lockedUntil: null,
        },
        now,
      ),
    ).toEqual({ allowed: true });

    expect(
      evaluateAnonymousAccessState(
        {
          expiresAt: new Date(now.getTime() + 60_000),
          revokedAt: now,
          lockedUntil: null,
        },
        now,
      ),
    ).toEqual({ allowed: false, reason: "revoked" });

    expect(
      evaluateAnonymousAccessState(
        {
          expiresAt: new Date(now.getTime() - 1),
          revokedAt: null,
          lockedUntil: null,
        },
        now,
      ),
    ).toEqual({ allowed: false, reason: "expired" });

    expect(
      evaluateAnonymousAccessState(
        {
          expiresAt: new Date(now.getTime() + 60_000),
          revokedAt: null,
          lockedUntil: new Date(now.getTime() + 5_000),
        },
        now,
      ),
    ).toEqual({ allowed: false, reason: "locked" });
  });

  it("creates and verifies signed anonymous session tokens with expiry and tamper checks", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const cookieToken = createAnonymousSessionToken(
      { reportId: "11111111-1111-4111-8111-111111111111", tokenVersion: 2 },
      TEST_SESSION_SECRET,
      { now, ttlSeconds: 300 },
    );

    const ok = verifyAnonymousSessionToken(
      cookieToken,
      TEST_SESSION_SECRET,
      new Date(now.getTime() + 60_000),
    );
    expect(ok).toEqual({
      valid: true,
      payload: {
        reportId: "11111111-1111-4111-8111-111111111111",
        tokenVersion: 2,
        exp: Math.floor(now.getTime() / 1000) + 300,
      },
    });

    const expired = verifyAnonymousSessionToken(
      cookieToken,
      TEST_SESSION_SECRET,
      new Date(now.getTime() + 301_000),
    );
    expect(expired).toEqual({ valid: false, reason: "expired" });

    const [p, s] = cookieToken.split(".");
    const tampered = `${p}.${s?.slice(0, -1)}Z`;
    expect(
      verifyAnonymousSessionToken(tampered, TEST_SESSION_SECRET, now),
    ).toEqual({ valid: false, reason: "invalid_signature" });
  });
});
