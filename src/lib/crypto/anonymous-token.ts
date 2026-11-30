import crypto from "node:crypto";

// Unambiguous uppercase alphanumeric characters (excludes I, O, 0, 1).
const REPORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const REPORT_CODE_LENGTH = 6;

export const ANONYMOUS_SESSION_COOKIE_NAME = "rangkul_anon_session";
export const ANONYMOUS_SESSION_TTL_SECONDS = 2 * 60 * 60; // 2 hours
export const DEFAULT_ANONYMOUS_TOKEN_EXPIRY_DAYS = 90;

export interface AnonymousSessionPayload {
  reportId: string;
  tokenVersion: number;
  exp: number;
}

export function generateReportNumber(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");

  // Rejection sampling prevents modulo bias across the 32-char alphabet.
  const chars: string[] = [];
  const alphabetLength = REPORT_CODE_ALPHABET.length;
  const maxValidByte = Math.floor(256 / alphabetLength) * alphabetLength;

  while (chars.length < REPORT_CODE_LENGTH) {
    const randomBytes = crypto.randomBytes(16);
    for (const byte of randomBytes) {
      if (byte < maxValidByte) {
        const char = REPORT_CODE_ALPHABET[byte % alphabetLength];
        if (char) {
          chars.push(char);
          if (chars.length === REPORT_CODE_LENGTH) {
            break;
          }
        }
      }
    }
  }

  return `RNK-${year}${month}-${chars.join("")}`;
}

export function generateAccessToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * Generates a 128-bit cryptographic recovery code formatted as 4x8 uppercase hex.
 */
export function generateRecoveryCode(): string {
  const rawHex = crypto.randomBytes(16).toString("hex").toUpperCase();
  return `${rawHex.slice(0, 8)}-${rawHex.slice(8, 16)}-${rawHex.slice(16, 24)}-${rawHex.slice(24, 32)}`;
}

export function normalizeRecoveryCode(input: string): string {
  return input.replace(/[\s-]+/g, "").trim().toUpperCase();
}

export function hashAnonymousSecret(secret: string, pepper: string): string {
  if (pepper.length < 32) {
    throw new Error("ANONYMOUS_TOKEN_PEPPER minimal 32 karakter.");
  }
  return crypto.createHmac("sha256", pepper).update(secret, "utf8").digest("hex");
}

export function verifyAnonymousSecret(
  secret: string,
  expectedHashHex: string,
  pepper: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expectedHashHex)) {
    return false;
  }
  const actualHex = hashAnonymousSecret(secret, pepper);
  const actualBuf = Buffer.from(actualHex, "hex");
  const expectedBuf = Buffer.from(expectedHashHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function calculateLockout(
  currentFailedAttempts: number,
  now: Date = new Date(),
): { nextFailedAttempts: number; lockedUntil: Date | null } {
  const nextFailedAttempts = currentFailedAttempts + 1;
  if (nextFailedAttempts >= 10) {
    return {
      nextFailedAttempts,
      lockedUntil: new Date(now.getTime() + 60 * 60 * 1000),
    };
  }
  if (nextFailedAttempts >= 5) {
    return {
      nextFailedAttempts,
      lockedUntil: new Date(now.getTime() + 15 * 60 * 1000),
    };
  }
  return {
    nextFailedAttempts,
    lockedUntil: null,
  };
}

export function evaluateAnonymousAccessState(
  record: {
    expiresAt: Date;
    revokedAt: Date | null;
    lockedUntil: Date | null;
  },
  now: Date = new Date(),
): { allowed: true } | { allowed: false; reason: "revoked" | "expired" | "locked" } {
  if (record.revokedAt !== null) {
    return { allowed: false, reason: "revoked" };
  }
  if (record.expiresAt.getTime() <= now.getTime()) {
    return { allowed: false, reason: "expired" };
  }
  if (record.lockedUntil !== null && record.lockedUntil.getTime() > now.getTime()) {
    return { allowed: false, reason: "locked" };
  }
  return { allowed: true };
}

export function createAnonymousSessionToken(
  input: { reportId: string; tokenVersion: number },
  secret: string,
  options?: { now?: Date; ttlSeconds?: number },
): string {
  if (secret.length < 32) {
    throw new Error("ANONYMOUS_SESSION_SECRET minimal 32 karakter.");
  }
  const nowSeconds = Math.floor((options?.now ?? new Date()).getTime() / 1000);
  const ttlSeconds = options?.ttlSeconds ?? ANONYMOUS_SESSION_TTL_SECONDS;
  const payload: AnonymousSessionPayload = {
    reportId: input.reportId,
    tokenVersion: input.tokenVersion,
    exp: nowSeconds + ttlSeconds,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifyAnonymousSessionToken(
  token: string,
  secret: string,
  now: Date = new Date(),
):
  | { valid: true; payload: AnonymousSessionPayload }
  | { valid: false; reason: "malformed" | "invalid_signature" | "expired" } {
  if (secret.length < 32) {
    throw new Error("ANONYMOUS_SESSION_SECRET minimal 32 karakter.");
  }
  const segments = token.split(".");
  if (segments.length !== 2) {
    return { valid: false, reason: "malformed" };
  }
  const [encodedPayload, providedSignature] = segments;
  if (!encodedPayload || !providedSignature) {
    return { valid: false, reason: "malformed" };
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, reason: "invalid_signature" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    return { valid: false, reason: "malformed" };
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { valid: false, reason: "malformed" };
  }

  const candidate = parsed as Partial<AnonymousSessionPayload>;
  if (
    typeof candidate.reportId !== "string" ||
    candidate.reportId.length === 0 ||
    typeof candidate.tokenVersion !== "number" ||
    !Number.isInteger(candidate.tokenVersion) ||
    candidate.tokenVersion < 1 ||
    typeof candidate.exp !== "number" ||
    !Number.isFinite(candidate.exp)
  ) {
    return { valid: false, reason: "malformed" };
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (candidate.exp <= nowSeconds) {
    return { valid: false, reason: "expired" };
  }

  return {
    valid: true,
    payload: {
      reportId: candidate.reportId,
      tokenVersion: candidate.tokenVersion,
      exp: candidate.exp,
    },
  };
}
