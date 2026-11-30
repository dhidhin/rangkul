import {
  createEdgeAdminClient,
  jsonResponse,
  verifyInternalSecret,
} from "../_shared/auth.ts";
import { calculateBackoffSeconds, sendViaWablasV2 } from "../_shared/wablas.ts";

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }
  if (!verifyInternalSecret(request)) {
    return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
  }

  const body = (await request.json().catch(() => null)) as {
    reportId?: string;
  } | null;

  if (!body?.reportId) {
    return jsonResponse({ ok: false, error: "reportId is required" }, 400);
  }

  const admin = createEdgeAdminClient();
  const { data: pendingCritical, error } = await admin
    .from("notification_outbox")
    .select(
      "id, reference_id, recipient_phone_e164, message_text, attempt_count, max_attempts",
    )
    .eq("report_id", body.reportId)
    .eq("event_type", "critical_report")
    .eq("status", "pending");

  if (error) {
    return jsonResponse({ ok: false, error: error.message }, 500);
  }

  let sentCount = 0;
  let failedCount = 0;

  for (const item of pendingCritical ?? []) {
    // Atomically mark as processing to prevent duplicate cron dispatch.
    const { data: claimed } = await admin
      .from("notification_outbox")
      .update({ status: "processing", locked_at: new Date().toISOString() })
      .eq("id", item.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (!claimed) continue;

    const attemptNumber = Number(item.attempt_count) + 1;
    const result = await sendViaWablasV2(
      item.recipient_phone_e164 as string,
      item.message_text as string,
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
    } else {
      const nextRetryAt = new Date(
        Date.now() + calculateBackoffSeconds(attemptNumber) * 1000,
      ).toISOString();
      await admin
        .from("notification_outbox")
        .update({
          status:
            attemptNumber >= Number(item.max_attempts) ? "dead_letter" : "failed",
          attempt_count: attemptNumber,
          next_retry_at: nextRetryAt,
          locked_at: null,
          last_error: result.errorMessage,
        })
        .eq("id", item.id);
      failedCount += 1;
    }
  }

  return jsonResponse({
    ok: true,
    dispatched: sentCount,
    failedFallbackToOutbox: failedCount,
  });
});
