import {
  createEdgeAdminClient,
  jsonResponse,
  verifySecretValue,
} from "../_shared/auth.ts";

type DeliveryStatus = "sent" | "delivered" | "read" | "failed" | "rejected";

function mapStatus(raw: string): DeliveryStatus {
  const lower = raw.trim().toLowerCase();
  if (lower === "delivered" || lower === "receive" || lower === "received") {
    return "delivered";
  }
  if (lower === "read" || lower === "seen") {
    return "read";
  }
  if (lower === "reject" || lower === "rejected" || lower === "cancel") {
    return "rejected";
  }
  if (lower === "fail" || lower === "failed" || lower === "error") {
    return "failed";
  }
  return "sent";
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  const expectedSecret = Deno.env.get("WABLAS_WEBHOOK_SECRET") ?? "";
  const url = new URL(request.url);
  const providedSecret =
    request.headers.get("x-webhook-secret") ?? url.searchParams.get("secret");

  if (!verifySecretValue(providedSecret, expectedSecret)) {
    return jsonResponse({ ok: false, error: "Unauthorized webhook" }, 401);
  }

  const payload = (await request.json().catch(() => null)) as {
    id?: string;
    message_id?: string;
    status?: string;
    note?: string;
  } | null;

  const providerMessageId = payload?.id ?? payload?.message_id;
  if (!providerMessageId || !payload?.status) {
    return jsonResponse({ ok: false, error: "Invalid webhook payload" }, 400);
  }

  const admin = createEdgeAdminClient();
  const { data: existingLog } = await admin
    .from("notification_logs")
    .select("outbox_id, reference_id, attempt_number")
    .eq("provider_message_id", providerMessageId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const normalizedStatus = mapStatus(payload.status);

  // Append-only log entry preserving delivery status history.
  const { error } = await admin.from("notification_logs").insert({
    outbox_id: existingLog?.outbox_id ?? null,
    reference_id: existingLog?.reference_id ?? `webhook:${providerMessageId}`,
    attempt_number: Number(existingLog?.attempt_number ?? 1),
    provider_message_id: providerMessageId,
    http_status: 200,
    status: normalizedStatus,
    provider_payload: {
      webhookStatus: payload.status,
      note: typeof payload.note === "string" ? payload.note.slice(0, 200) : null,
    },
    error_message:
      normalizedStatus === "failed" || normalizedStatus === "rejected"
        ? (payload.note ?? "Delivery failed via webhook")
        : null,
  });

  if (error) {
    return jsonResponse({ ok: false, error: error.message }, 500);
  }

  return jsonResponse({ ok: true, status: normalizedStatus });
});
