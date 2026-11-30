import { describe, expect, it } from "vitest";
import { redactSensitiveObject, verifyOriginHeader } from "@/lib/security/csrf";
import { hashRateLimitKey, InMemoryRateLimiter } from "@/lib/security/rate-limit";

describe("rate-limit and csrf/redaction", () => {
  it("enforces rate limit quota and resets after window expires", async () => {
    const limiter = new InMemoryRateLimiter();
    const start = 1_700_000_000_000;

    for (let i = 0; i < 5; i += 1) {
      const res = await limiter.consume("anon-bucket", "PUBLIC_ANON_SUBMIT", start);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(4 - i);
    }

    const blocked = await limiter.consume("anon-bucket", "PUBLIC_ANON_SUBMIT", start);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    // After 15 minutes
    const afterWindow = await limiter.consume(
      "anon-bucket",
      "PUBLIC_ANON_SUBMIT",
      start + 15 * 60 * 1000 + 1,
    );
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(4);
  });

  it("hashes rate limit keys deterministically without exposing raw values", () => {
    const hashed = hashRateLimitKey("192.168.1.50", "salt-value");
    expect(hashed).toMatch(/^[a-f0-9]{64}$/);
    expect(hashed).not.toContain("192.168");
  });

  it("verifies Origin/Referer on mutating requests and redacts log fields", () => {
    const allowedAppUrl = "https://rangkul.sekolah.sch.id";

    const getReq = new Request("https://rangkul.sekolah.sch.id/api/public/metadata", {
      method: "GET",
    });
    expect(verifyOriginHeader(getReq, allowedAppUrl)).toBe(true);

    const validPost = new Request("https://rangkul.sekolah.sch.id/api/anonymous/reports", {
      method: "POST",
      headers: { origin: "https://rangkul.sekolah.sch.id" },
    });
    expect(verifyOriginHeader(validPost, allowedAppUrl)).toBe(true);

    const evilPost = new Request("https://rangkul.sekolah.sch.id/api/anonymous/reports", {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    });
    expect(verifyOriginHeader(evilPost, allowedAppUrl)).toBe(false);

    const noOriginPost = new Request("https://rangkul.sekolah.sch.id/api/anonymous/reports", {
      method: "POST",
    });
    expect(verifyOriginHeader(noOriginPost, allowedAppUrl)).toBe(false);

    const sanitized = redactSensitiveObject({
      requestId: "req-1",
      accessToken: "secret-token",
      nested: {
        chronology: "cerita sensitif",
        safeField: "ok",
      },
    });
    expect(sanitized).toEqual({
      requestId: "req-1",
      accessToken: "[REDACTED]",
      nested: {
        chronology: "[REDACTED]",
        safeField: "ok",
      },
    });
  });
});
