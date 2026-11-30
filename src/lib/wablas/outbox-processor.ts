import {
  calculateOutboxBackoffSeconds,
  shouldMarkDeadLetter,
} from "@/lib/wablas/redaction";
import type { SendWablasMessageResult } from "@/lib/wablas/client";
import type { OutboxStatus } from "@/types/domain";

export interface OutboxDispatchItem {
  id: string;
  reference_id: string;
  recipient_phone_e164: string;
  message_text: string;
  attempt_count: number;
  max_attempts: number;
}

export interface OutboxProcessDeps {
  sendFn: (input: {
    phoneE164: string;
    message: string;
  }) => Promise<SendWablasMessageResult>;
  recordLogFn: (entry: {
    outbox_id: string;
    reference_id: string;
    attempt_number: number;
    provider_message_id: string | null;
    http_status: number | null;
    status: "sent" | "failed";
    provider_payload: Record<string, unknown> | null;
    error_message: string | null;
  }) => Promise<void>;
  updateOutboxFn: (
    outboxId: string,
    patch: {
      status: OutboxStatus;
      attempt_count: number;
      next_retry_at?: string;
      locked_at: null;
      last_error: string | null;
    },
  ) => Promise<void>;
  now?: Date;
  jitterFactor?: number;
}

export async function processOutboxItem(
  item: OutboxDispatchItem,
  deps: OutboxProcessDeps,
): Promise<{ finalStatus: OutboxStatus; attemptNumber: number }> {
  const attemptNumber = item.attempt_count + 1;
  const now = deps.now ?? new Date();

  const result = await deps.sendFn({
    phoneE164: item.recipient_phone_e164,
    message: item.message_text,
  });

  await deps.recordLogFn({
    outbox_id: item.id,
    reference_id: item.reference_id,
    attempt_number: attemptNumber,
    provider_message_id: result.providerMessageId,
    http_status: result.httpStatus || null,
    status: result.ok ? "sent" : "failed",
    provider_payload: result.sanitizedPayload,
    error_message: result.errorMessage,
  });

  if (result.ok) {
    await deps.updateOutboxFn(item.id, {
      status: "sent",
      attempt_count: attemptNumber,
      locked_at: null,
      last_error: null,
    });
    return { finalStatus: "sent", attemptNumber };
  }

  const deadLetter = shouldMarkDeadLetter(attemptNumber, item.max_attempts);
  if (deadLetter) {
    await deps.updateOutboxFn(item.id, {
      status: "dead_letter",
      attempt_count: attemptNumber,
      locked_at: null,
      last_error: result.errorMessage ?? "Max retry attempts reached.",
    });
    return { finalStatus: "dead_letter", attemptNumber };
  }

  const backoffSeconds = calculateOutboxBackoffSeconds(
    attemptNumber,
    deps.jitterFactor ?? 0,
  );
  const nextRetryAt = new Date(now.getTime() + backoffSeconds * 1000);

  await deps.updateOutboxFn(item.id, {
    status: "failed",
    attempt_count: attemptNumber,
    next_retry_at: nextRetryAt.toISOString(),
    locked_at: null,
    last_error: result.errorMessage ?? "Transient delivery failure.",
  });
  return { finalStatus: "failed", attemptNumber };
}
