import {
  createEdgeAdminClient,
  jsonResponse,
  verifyInternalSecret,
} from "../_shared/auth.ts";
import { calculateBackoffSeconds, sendViaWablasV2 } from "../_shared/wablas.ts";

interface OutboxRow {
  id: string;
  reference_id: string;
  recipient_phone_e164: string;
  message_text: string;
  attempt_count: number;
  max_attempts: number;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }
  if (!verifyInternalSecret(request)) {
    return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
  }

  const admin = createEdgeAdminClient();
  const body = (await request.json().catch(() => ({}))) as {
    mode?: string;
    phoneE164?: string;
  };

  if (body.mode === "test" && body.phoneE164) {
    const referenceId = `wablas-test-${Date.now()}`;
    const testMessage =
      "[Rangkul] Pesan uji koneksi Wablas API v2 berhasil dikirim dari Supabase Edge Function.";
    const sendRes = await sendViaWablasV2(body.phoneE164, testMessage);

    await admin.from("notification_logs").insert({
      outbox_id: null,
      reference_id: referenceId,
      attempt_number: 1,
      provider_message_id: sendRes.providerMessageId,
      http_status: sendRes.httpStatus || null,
      status: sendRes.ok ? "sent" : "failed",
      provider_payload: sendRes.sanitizedPayload,
      error_message: sendRes.errorMessage,
    });

    if (!sendRes.ok) {
      return jsonResponse(
        { ok: false, error: sendRes.errorMessage ?? "Wablas test failed" },
        502,
      );
    }

    return jsonResponse({
      ok: true,
      providerMessageId: sendRes.providerMessageId,
    });
  }

  // Enqueue overdue 15m critical SLA escalations & due follow-ups safely.
  await admin.rpc("enqueue_overdue_critical_escalations");

  const { data: claimed, error: claimError } = await admin.rpc(
    "claim_notification_outbox_batch",
    { p_batch_size: 20 },
  );

  if (claimError) {
    return jsonResponse({ ok: false, error: claimError.message }, 500);
  }

  const rows = (claimed ?? []) as OutboxRow[];
  let sentCount = 0;
  let failedCount = 0;
  let deadLetterCount = 0;

  for (const item of rows) {
    const attemptNumber = item.attempt_count + 1;
    const result = await sendViaWablasV2(
      item.recipient_phone_e164,
      item.message_text,
    );

    await admin.from("notification_logs").insert({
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
      await admin
        .from("notification_outbox")
        .update({
          status: "sent",
          attempt_count: attemptNumber,
          locked_at: null,
          last_error: null,
        })
        .eq("id", item.id);
      sentCount += 1;
    } else if (attemptNumber >= item.max_attempts) {
      await admin
        .from("notification_outbox")
        .update({
          status: "dead_letter",
          attempt_count: attemptNumber,
          locked_at: null,
          last_error: result.errorMessage ?? "Max attempts reached",
        })
        .eq("id", item.id);
      deadLetterCount += 1;
    } else {
      const backoffSec = calculateBackoffSeconds(attemptNumber);
      const nextRetryAt = new Date(Date.now() + backoffSec * 1000).toISOString();
      await admin
        .from("notification_outbox")
        .update({
          status: "failed",
          attempt_count: attemptNumber,
          next_retry_at: nextRetryAt,
          locked_at: null,
          last_error: result.errorMessage ?? "Transient delivery failure",
        })
        .eq("id", item.id);
      failedCount += 1;
    }
  }

  return jsonResponse({
    ok: true,
    processed: rows.length,
    sentCount,
    failedCount,
    deadLetterCount,
  });
});
