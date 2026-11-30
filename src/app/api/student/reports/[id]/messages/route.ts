import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { decryptField, encryptField } from "@/lib/crypto/field-encryption";
import { enqueueStudentMessageNotifications } from "@/lib/notifications/outbox";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { assertStudentOwnsReport } from "@/lib/student/ownership";
import { sendCaseMessageSchema } from "@/lib/validations/report";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const owns = await assertStudentOwnsReport(
    auth.supabase,
    idCheck.id,
    auth.user.id,
  );
  if (!owns) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const { searchParams } = new URL(request.url);
  const after = searchParams.get("after")?.trim() ?? "";

  let query = auth.supabase
    .from("case_messages")
    .select("id, sender_type, body_encrypted, is_read_by_reporter, created_at")
    .eq("report_id", idCheck.id)
    .order("created_at", { ascending: true })
    .limit(100);

  if (after && !Number.isNaN(Date.parse(after))) {
    query = query.gt("created_at", after);
  }

  const { data, error } = await query;
  if (error) {
    return apiError(
      "MESSAGES_FETCH_FAILED",
      "Gagal memuat pesan chat kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const unreadIds = (data ?? [])
    .filter((m) => m.sender_type === "counselor" && !m.is_read_by_reporter)
    .map((m) => m.id as string);

  if (unreadIds.length > 0) {
    await auth.supabase
      .from("case_messages")
      .update({
        is_read_by_reporter: true,
        read_at: new Date().toISOString(),
      })
      .in("id", unreadIds);
  }

  const messages = (data ?? []).map((m) => ({
    id: m.id as string,
    senderType: m.sender_type as string,
    body: decryptField(m.body_encrypted as string),
    createdAt: m.created_at as string,
  }));

  return apiSuccess(
    {
      messages,
      serverTime: new Date().toISOString(),
    },
    { requestId: auth.requestId },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const owns = await assertStudentOwnsReport(
    auth.supabase,
    idCheck.id,
    auth.user.id,
  );
  if (!owns) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const rateCheck = await getRateLimiter().consume(
    `chat:${idCheck.id}`,
    "CHAT_MESSAGE",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak pesan dikirim. Mohon tunggu sebentar.",
      429,
      undefined,
      auth.requestId,
    );
  }

  const parsed = await parseJsonBody(
    request,
    sendCaseMessageSchema,
    auth.requestId,
  );
  if (!parsed.ok) return parsed.response;

  const encrypted = encryptField(parsed.data.body);

  const { data: report } = await auth.supabase
    .from("reports")
    .select("report_number")
    .eq("id", idCheck.id)
    .maybeSingle();

  const { data: inserted, error } = await auth.supabase
    .from("case_messages")
    .insert({
      report_id: idCheck.id,
      sender_type: "student",
      sender_profile_id: auth.user.id,
      body_encrypted: encrypted.ciphertext,
      encryption_key_id: encrypted.keyId,
      is_read_by_reporter: true,
      is_read_by_counselor: false,
    })
    .select("id, sender_type, created_at")
    .single();

  if (error || !inserted) {
    return apiError(
      "MESSAGE_SEND_FAILED",
      "Gagal mengirim pesan.",
      500,
      undefined,
      auth.requestId,
    );
  }

  if (report?.report_number) {
    await enqueueStudentMessageNotifications({
      reportId: idCheck.id,
      reportNumber: report.report_number as string,
    });
  }

  return apiSuccess(
    {
      id: inserted.id as string,
      senderType: inserted.sender_type as string,
      body: parsed.data.body,
      createdAt: inserted.created_at as string,
    },
    { status: 201, requestId: auth.requestId },
  );
}
