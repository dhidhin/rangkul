import { apiError, apiSuccess } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/admin-helpers";
import { requireAnonymousSession } from "@/lib/anonymous/session";
import { decryptField, encryptField } from "@/lib/crypto/field-encryption";
import { enqueueStudentMessageNotifications } from "@/lib/notifications/outbox";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendCaseMessageSchema } from "@/lib/validations/report";

export async function GET(request: Request) {
  const session = await requireAnonymousSession(request, { checkCsrf: false });
  if (!session.ok) return session.response;

  const { searchParams } = new URL(request.url);
  const after = searchParams.get("after")?.trim() ?? "";

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("case_messages")
    .select("id, sender_type, body_encrypted, is_read_by_reporter, created_at")
    .eq("report_id", session.reportId)
    .order("created_at", { ascending: true })
    .limit(100);

  if (after && !Number.isNaN(Date.parse(after))) {
    query = query.gt("created_at", after);
  }

  const { data, error } = await query;
  if (error) {
    return apiError(
      "MESSAGES_FETCH_FAILED",
      "Gagal memuat pesan kasus.",
      500,
      undefined,
      session.requestId,
    );
  }

  const unreadCounselorIds = (data ?? [])
    .filter((m) => m.sender_type === "counselor" && !m.is_read_by_reporter)
    .map((m) => m.id as string);

  if (unreadCounselorIds.length > 0) {
    await admin
      .from("case_messages")
      .update({
        is_read_by_reporter: true,
        read_at: new Date().toISOString(),
      })
      .in("id", unreadCounselorIds);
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
    { requestId: session.requestId },
  );
}

export async function POST(request: Request) {
  const session = await requireAnonymousSession(request, { checkCsrf: true });
  if (!session.ok) return session.response;

  const rateCheck = await getRateLimiter().consume(
    `chat:${session.reportId}`,
    "CHAT_MESSAGE",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak pesan dikirim. Mohon tunggu sebentar.",
      429,
      undefined,
      session.requestId,
    );
  }

  const parsed = await parseJsonBody(
    request,
    sendCaseMessageSchema,
    session.requestId,
  );
  if (!parsed.ok) return parsed.response;

  const encrypted = encryptField(parsed.data.body);
  const admin = createSupabaseAdminClient();

  const { data: report } = await admin
    .from("reports")
    .select("report_number")
    .eq("id", session.reportId)
    .maybeSingle();

  const { data: inserted, error } = await admin
    .from("case_messages")
    .insert({
      report_id: session.reportId,
      sender_type: "anonymous_reporter",
      sender_profile_id: null,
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
      session.requestId,
    );
  }

  if (report?.report_number) {
    await enqueueStudentMessageNotifications({
      reportId: session.reportId,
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
    { status: 201, requestId: session.requestId },
  );
}
