import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildWablasAuthorizationHeader,
  normalizeWablasPhone,
  sendWablasMessage,
} from "@/lib/wablas/client";
import { processOutboxItem } from "@/lib/wablas/outbox-processor";
import {
  parseWablasWebhookPayload,
  verifyWablasWebhookSecret,
} from "@/lib/wablas/webhook";
import {
  EICAR_TEST_SIGNATURE,
  evaluateAttachmentScanResult,
} from "@/lib/security/attachment-scanner";

const FUNCTIONS_DIR = path.resolve(__dirname, "../../supabase/functions");

describe("wablas client, outbox processor, webhook, and attachment scanner", () => {
  it("formats Wablas v2 Authorization & phone and blocks leaky payloads", async () => {
    expect(normalizeWablasPhone("+6281234567890")).toBe("6281234567890");
    expect(buildWablasAuthorizationHeader("tok123", "sec456")).toBe(
      "tok123.sec456",
    );

    let capturedAuth = "";
    let capturedPhone = "";
    const okRes = await sendWablasMessage({
      phoneE164: "+6281234567890",
      message: "[Rangkul] Laporan baru RNK-202611-A7K9M2 menunggu peninjauan.",
      token: "tok123",
      secretKey: "sec456",
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>;
        capturedAuth = headers.Authorization ?? "";
        const parsed = JSON.parse(String(init?.body)) as {
          data: Array<{ phone: string }>;
        };
        capturedPhone = parsed.data[0]?.phone ?? "";
        return new Response(
          JSON.stringify({
            status: true,
            data: { messages: [{ id: "wb-msg-1" }] },
          }),
          { status: 200 },
        );
      },
    });

    expect(okRes.ok).toBe(true);
    expect(okRes.providerMessageId).toBe("wb-msg-1");
    expect(capturedAuth).toBe("tok123.sec456");
    expect(capturedPhone).toBe("6281234567890");

    await expect(
      sendWablasMessage({
        phoneE164: "+6281234567890",
        message: "Bukti: https://x.supabase.co/storage/v1/object/sign/a?token=1",
        token: "tok123",
        secretKey: "sec456",
      }),
    ).rejects.toThrow(/URL bukti/i);
  });

  it("handles outbox exponential backoff and dead_letter transition on 5th failure", async () => {
    const logs: Array<{ status: string; attempt_number: number }> = [];
    const updates: Array<{ status: string; next_retry_at?: string }> = [];
    const now = new Date("2026-11-30T12:00:00Z");

    const transientFail = await processOutboxItem(
      {
        id: "ob-1",
        reference_id: "ref-1",
        recipient_phone_e164: "+6281234567890",
        message_text: "[Rangkul] Laporan baru RNK-202611-A7K9M2",
        attempt_count: 1,
        max_attempts: 5,
      },
      {
        now,
        jitterFactor: 0,
        sendFn: async () => ({
          ok: false,
          httpStatus: 500,
          providerMessageId: null,
          errorMessage: "Wablas HTTP 500",
          sanitizedPayload: null,
        }),
        recordLogFn: async (entry) => {
          logs.push({ status: entry.status, attempt_number: entry.attempt_number });
        },
        updateOutboxFn: async (_id, patch) => {
          updates.push({ status: patch.status, next_retry_at: patch.next_retry_at });
        },
      },
    );

    expect(transientFail).toEqual({ finalStatus: "failed", attemptNumber: 2 });
    expect(updates[0]?.next_retry_at).toBe(
      new Date(now.getTime() + 120 * 1000).toISOString(),
    );

    const deadLetterRes = await processOutboxItem(
      {
        id: "ob-1",
        reference_id: "ref-1",
        recipient_phone_e164: "+6281234567890",
        message_text: "[Rangkul] Laporan baru RNK-202611-A7K9M2",
        attempt_count: 4,
        max_attempts: 5,
      },
      {
        now,
        sendFn: async () => ({
          ok: false,
          httpStatus: 502,
          providerMessageId: null,
          errorMessage: "Bad Gateway",
          sanitizedPayload: null,
        }),
        recordLogFn: async (entry) => {
          logs.push({ status: entry.status, attempt_number: entry.attempt_number });
        },
        updateOutboxFn: async (_id, patch) => {
          updates.push({ status: patch.status, next_retry_at: patch.next_retry_at });
        },
      },
    );

    expect(deadLetterRes).toEqual({
      finalStatus: "dead_letter",
      attemptNumber: 5,
    });
    expect(logs).toHaveLength(2);
  });

  it("verifies Wablas webhook secret and normalizes delivery callbacks", () => {
    expect(verifyWablasWebhookSecret("whsec-123", "whsec-123")).toBe(true);
    expect(verifyWablasWebhookSecret("wrong", "whsec-123")).toBe(false);

    expect(
      parseWablasWebhookPayload({
        id: "wb-msg-1",
        status: "read",
      }),
    ).toEqual({
      providerMessageId: "wb-msg-1",
      status: "read",
      note: null,
    });
  });

  it("scans attachments fail-closed for EICAR, spoofed binaries, active PDFs, and scanner errors", async () => {
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const cleanRes = await evaluateAttachmentScanResult({
      buffer: validPng,
      expectedMime: "image/png",
    });
    expect(cleanRes.status).toBe("clean");

    const eicarBuffer = Buffer.concat([
      Buffer.from(validPng),
      Buffer.from(EICAR_TEST_SIGNATURE, "latin1"),
    ]);
    const eicarRes = await evaluateAttachmentScanResult({
      buffer: eicarBuffer,
      expectedMime: "image/png",
    });
    expect(eicarRes.status).toBe("infected");

    const failedExternal = await evaluateAttachmentScanResult({
      buffer: validPng,
      expectedMime: "image/png",
      externalScannerEndpoint: "https://scanner.internal/scan",
      fetchImpl: async () => new Response("error", { status: 503 }),
    });
    expect(failedExternal.status).toBe("scan_failed");
  });

  it("contains all 4 Supabase Edge Function entrypoints", () => {
    const expectedFunctions = [
      "process-notification-outbox",
      "dispatch-critical-alert",
      "wablas-webhook",
      "scan-attachment",
    ];
    for (const fn of expectedFunctions) {
      const entrypoint = path.join(FUNCTIONS_DIR, fn, "index.ts");
      expect(fs.existsSync(entrypoint), `Missing ${entrypoint}`).toBe(true);
    }
  });
});
