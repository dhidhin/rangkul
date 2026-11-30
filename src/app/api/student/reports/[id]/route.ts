import { validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  decryptField,
  decryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { assertStudentOwnsReport } from "@/lib/student/ownership";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const ownsReport = await assertStudentOwnsReport(
    auth.supabase,
    idCheck.id,
    auth.user.id,
  );
  if (!ownsReport) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const [reportRes, partiesRes, attachmentsRes, historyRes] = await Promise.all([
    auth.supabase
      .from("reports")
      .select(
        "id, report_number, status, urgency, is_emergency, title_encrypted, chronology_encrypted, location_encrypted, resolution_summary_encrypted, incident_at, created_at, updated_at, categories(name)",
      )
      .eq("id", idCheck.id)
      .maybeSingle(),
    auth.supabase
      .from("report_parties")
      .select(
        "id, party_role, name_encrypted, class_or_relation_encrypted, notes_encrypted",
      )
      .eq("report_id", idCheck.id)
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("report_attachments")
      .select(
        "id, original_filename_encrypted, mime_type, file_size_bytes, scan_status, created_at",
      )
      .eq("report_id", idCheck.id)
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("case_status_history")
      .select("id, from_status, to_status, created_at")
      .eq("report_id", idCheck.id)
      .order("created_at", { ascending: true }),
  ]);

  if (reportRes.error || !reportRes.data) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const report = reportRes.data;
  const category = report.categories as unknown as { name: string } | null;

  return apiSuccess(
    {
      id: report.id as string,
      reportNumber: report.report_number as string,
      categoryName: category?.name ?? "Umum",
      status: report.status as string,
      urgency: report.urgency as string,
      isEmergency: Boolean(report.is_emergency),
      title: decryptField(report.title_encrypted as string),
      chronology: decryptField(report.chronology_encrypted as string),
      location: decryptField(report.location_encrypted as string),
      resolutionSummary: decryptOptionalField(
        report.resolution_summary_encrypted as string | null,
      ),
      incidentAt: report.incident_at as string,
      createdAt: report.created_at as string,
      updatedAt: report.updated_at as string,
      parties: (partiesRes.data ?? []).map((p) => ({
        id: p.id as string,
        partyRole: p.party_role as string,
        name: decryptField(p.name_encrypted as string),
        classOrRelation: decryptOptionalField(
          p.class_or_relation_encrypted as string | null,
        ),
        notes: decryptOptionalField(p.notes_encrypted as string | null),
      })),
      attachments: (attachmentsRes.data ?? []).map((a) => ({
        id: a.id as string,
        originalFilename: decryptField(a.original_filename_encrypted as string),
        mimeType: a.mime_type as string,
        fileSizeBytes: Number(a.file_size_bytes),
        scanStatus: a.scan_status as string,
        createdAt: a.created_at as string,
      })),
      timeline: historyRes.data ?? [],
    },
    { requestId: auth.requestId },
  );
}
