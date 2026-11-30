import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAnonymousSession } from "@/lib/anonymous/session";
import { decryptField } from "@/lib/crypto/field-encryption";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const session = await requireAnonymousSession(request, { checkCsrf: false });
  if (!session.ok) return session.response;

  const admin = createSupabaseAdminClient();
  const [reportRes, historyRes, attachmentRes] = await Promise.all([
    admin
      .from("reports")
      .select(
        "id, report_number, status, urgency, is_emergency, title_encrypted, location_encrypted, incident_at, created_at, updated_at, categories(name)",
      )
      .eq("id", session.reportId)
      .eq("is_anonymous", true)
      .maybeSingle(),
    admin
      .from("case_status_history")
      .select("id, from_status, to_status, created_at")
      .eq("report_id", session.reportId)
      .order("created_at", { ascending: true }),
    admin
      .from("report_attachments")
      .select(
        "id, original_filename_encrypted, mime_type, file_size_bytes, scan_status, created_at",
      )
      .eq("report_id", session.reportId)
      .order("created_at", { ascending: true }),
  ]);

  if (reportRes.error || !reportRes.data) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan anonim tidak ditemukan.",
      404,
      undefined,
      session.requestId,
    );
  }

  const report = reportRes.data;
  const category = report.categories as unknown as { name: string } | null;

  const attachments = (attachmentRes.data ?? []).map((att) => ({
    id: att.id as string,
    originalFilename: decryptField(att.original_filename_encrypted as string),
    mimeType: att.mime_type as string,
    fileSizeBytes: Number(att.file_size_bytes),
    scanStatus: att.scan_status as string,
    createdAt: att.created_at as string,
  }));

  return apiSuccess(
    {
      id: report.id as string,
      reportNumber: report.report_number as string,
      categoryName: category?.name ?? "Umum",
      status: report.status as string,
      urgency: report.urgency as string,
      isEmergency: Boolean(report.is_emergency),
      title: decryptField(report.title_encrypted as string),
      location: decryptField(report.location_encrypted as string),
      incidentAt: report.incident_at as string,
      createdAt: report.created_at as string,
      updatedAt: report.updated_at as string,
      timeline: historyRes.data ?? [],
      attachments,
    },
    { requestId: session.requestId },
  );
}
