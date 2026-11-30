import crypto from "node:crypto";
import { z } from "zod";

export type NormalizedWebhookStatus =
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "rejected";

const rawWebhookSchema = z.object({
  id: z.string().trim().min(1).max(150).optional(),
  message_id: z.string().trim().min(1).max(150).optional(),
  status: z.string().trim().min(1).max(40),
  note: z.string().trim().max(300).optional(),
});

export function verifyWablasWebhookSecret(
  provided: string | null,
  expected: string,
): boolean {
  if (!provided || !expected) {
    return false;
  }
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function normalizeWablasStatus(rawStatus: string): NormalizedWebhookStatus {
  const lower = rawStatus.trim().toLowerCase();
  switch (lower) {
    case "delivered":
    case "receive":
    case "received":
      return "delivered";
    case "read":
    case "seen":
      return "read";
    case "reject":
    case "rejected":
    case "cancel":
      return "rejected";
    case "fail":
    case "failed":
    case "error":
      return "failed";
    default:
      return "sent";
  }
}

export function parseWablasWebhookPayload(raw: unknown): {
  providerMessageId: string;
  status: NormalizedWebhookStatus;
  note: string | null;
} | null {
  const parsed = rawWebhookSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  const providerMessageId = parsed.data.id ?? parsed.data.message_id;
  if (!providerMessageId) {
    return null;
  }

  return {
    providerMessageId,
    status: normalizeWablasStatus(parsed.data.status),
    note: parsed.data.note ?? null,
  };
}
