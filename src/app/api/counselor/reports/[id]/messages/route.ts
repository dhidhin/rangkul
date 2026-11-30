import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
} from "@/lib/counselor/context";
import { decryptField, encryptField } from "@/lib/crypto/field-encryption";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendCaseMessageSchema } from "@/lib/validations/report";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const { searchParams } = new URL(request.url);
  const after = searchParams.get("after")?.trim() ?? "";

  let query = auth.supabase
    .from("case_messages")
    .select(
      "id, sender_type, body_encrypted, is_read_by_counselor, created_at",
    )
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
      "Gagal memuat pesan chat siswa.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const unreadIds = (data ?? [])
    .filter(
      (m) =>
        (m.sender_type === "student" ||
          m.sender_type === "anonymous_reporter") &&
        !m.is_read_by_counselor,
    )
    .map((m) => m.id as string);

  if (unreadIds.length > 0) {
    await auth.supabase
      .from("case_messages")
      .update({
        is_read_by_counselor: true,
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
    { messages, serverTime: new Date().toISOString() },
    { requestId: auth.requestId },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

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

  const body = await parseJsonBody(
    request,
    sendCaseMessageSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data: report } = await auth.supabase
    .from("reports")
    .select("id, report_number, is_anonymous, first_responded_at")
    .eq("id", idCheck.id)
    .maybeSingle();

  if (!report) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const encrypted = encryptField(body.data.body);
  const { data: inserted, error } = await auth.supabase
    .from("case_messages")
    .insert({
      report_id: idCheck.id,
      sender_type: "counselor",
      sender_profile_id: auth.user.id,
      body_encrypted: encrypted.ciphertext,
      encryption_key_id: encrypted.keyId,
      is_read_by_counselor: true,
      is_read_by_reporter: false,
    })
    .select("id, sender_type, created_at")
    .single();

  if (error || !inserted) {
    return apiError(
      "MESSAGE_SEND_FAILED",
      "Gagal mengirim balasan chat.",
      500,
      undefined,
      auth.requestId,
    );
  }

  if (!report.first_responded_at) {
    await auth.supabase
      .from("reports")
      .update({ first_responded_at: new Date().toISOString() })
      .eq("id", idCheck.id);
  }

  if (!report.is_anonymous) {
    const { data: identity } = await auth.supabase
      .from("report_identities")
      .select("profile_id")
      .eq("report_id", idCheck.id)
      .maybeSingle();

    if (identity?.profile_id) {
      const admin = createSupabaseAdminClient();
      await admin.from("notifications").insert({
        recipient_profile_id: identity.profile_id as string,
        report_id: idCheck.id,
        event_type: "new_student_message",
        title: `Balasan Guru BK (${report.report_number as string})`,
        body: "Guru BK telah mengirim pesan baru pada laporanmu.",
      });
    }
  }

  return apiSuccess(
    {
      id: inserted.id as string,
      senderType: inserted.sender_type as string,
      body: body.data.body,
      createdAt: inserted.created_at as string,
    },
    { status: 201, requestId: auth.requestId },
  );
}
