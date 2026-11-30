import { validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
  loadSafeProfileNames,
} from "@/lib/counselor/context";
import {
  decryptField,
  decryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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

  const [
    reportRes,
    partiesRes,
    attachmentsRes,
    assignmentsRes,
    historyRes,
    counselorsRes,
  ] = await Promise.all([
    auth.supabase
      .from("reports")
      .select(
        "id, report_number, category_id, reported_class_id, is_anonymous, status, urgency, is_emergency, title_encrypted, chronology_encrypted, location_encrypted, resolution_summary_encrypted, incident_at, first_responded_at, follow_up_due_at, resolved_at, closed_at, created_at, updated_at, categories(name), classes(name)",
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
        "id, original_filename_encrypted, mime_type, file_size_bytes, scan_status, scanned_at, created_at",
      )
      .eq("report_id", idCheck.id)
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("case_assignments")
      .select(
        "id, counselor_teacher_id, is_primary, is_active, assigned_at, teachers(profile_id)",
      )
      .eq("report_id", idCheck.id)
      .eq("is_active", true)
      .order("is_primary", { ascending: false }),
    auth.supabase
      .from("case_status_history")
      .select(
        "id, from_status, to_status, from_urgency, to_urgency, changed_by_profile_id, reason_encrypted, created_at",
      )
      .eq("report_id", idCheck.id)
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("teachers")
      .select("id, profile_id, specialization")
      .eq("is_counselor", true)
      .eq("is_active", true),
  ]);

  if (reportRes.error || !reportRes.data) {
    return apiError(
      "REPORT_NOT_FOUND",
      "Laporan kasus tidak ditemukan.",
      404,
      undefined,
      auth.requestId,
    );
  }

  const report = reportRes.data;
  const isAnonymous = Boolean(report.is_anonymous);

  let reporter: {
    fullName: string;
    nisn: string;
    className: string | null;
    contact: string | null;
  } | null = null;

  let anonymousAccess: {
    expiresAt: string;
    revokedAt: string | null;
  } | null = null;

  const profileIdsToResolve = new Set<string>();
  for (const h of historyRes.data ?? []) {
    if (h.changed_by_profile_id) {
      profileIdsToResolve.add(h.changed_by_profile_id as string);
    }
  }
  for (const c of counselorsRes.data ?? []) {
    profileIdsToResolve.add(c.profile_id as string);
  }
  for (const a of assignmentsRes.data ?? []) {
    const t = a.teachers as unknown as { profile_id: string } | null;
    if (t?.profile_id) profileIdsToResolve.add(t.profile_id);
  }

  if (!isAnonymous) {
    const { data: identity } = await auth.supabase
      .from("report_identities")
      .select(
        "profile_id, reporter_contact_encrypted, students(nisn, classes(name))",
      )
      .eq("report_id", idCheck.id)
      .maybeSingle();

    if (identity) {
      profileIdsToResolve.add(identity.profile_id as string);
      const stu = identity.students as unknown as {
        nisn: string;
        classes: { name: string } | null;
      } | null;

      const resolvedNames = await loadSafeProfileNames([...profileIdsToResolve]);
      reporter = {
        fullName: resolvedNames.get(identity.profile_id as string) ?? "Siswa",
        nisn: stu?.nisn ?? "-",
        className: stu?.classes?.name ?? null,
        contact: decryptOptionalField(
          identity.reporter_contact_encrypted as string | null,
        ),
      };
    }
  } else {
    // Only fetch non-secret lifecycle dates via server admin client; never credential hashes.
    const admin = createSupabaseAdminClient();
    const { data: anonMeta } = await admin
      .from("anonymous_access")
      .select("expires_at, revoked_at")
      .eq("report_id", idCheck.id)
      .maybeSingle();
    if (anonMeta) {
      anonymousAccess = {
        expiresAt: anonMeta.expires_at as string,
        revokedAt: (anonMeta.revoked_at as string | null) ?? null,
      };
    }
  }

  const profileNames = await loadSafeProfileNames([...profileIdsToResolve]);
  const category = report.categories as unknown as { name: string } | null;
  const reportedClass = report.classes as unknown as { name: string } | null;

  return apiSuccess(
    {
      id: report.id as string,
      reportNumber: report.report_number as string,
      categoryName: category?.name ?? "Umum",
      reportedClassName: reportedClass?.name ?? null,
      isAnonymous,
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
      firstRespondedAt: (report.first_responded_at as string | null) ?? null,
      followUpDueAt: (report.follow_up_due_at as string | null) ?? null,
      resolvedAt: (report.resolved_at as string | null) ?? null,
      closedAt: (report.closed_at as string | null) ?? null,
      createdAt: report.created_at as string,
      reporter,
      anonymousAccess,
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
        scannedAt: (a.scanned_at as string | null) ?? null,
        createdAt: a.created_at as string,
      })),
      assignments: (assignmentsRes.data ?? []).map((a) => {
        const t = a.teachers as unknown as { profile_id: string } | null;
        return {
          id: a.id as string,
          counselorTeacherId: a.counselor_teacher_id as string,
          counselorName: t?.profile_id
            ? (profileNames.get(t.profile_id) ?? "Guru BK")
            : "Guru BK",
          isPrimary: Boolean(a.is_primary),
          assignedAt: a.assigned_at as string,
        };
      }),
      timeline: (historyRes.data ?? []).map((h) => ({
        id: h.id as string,
        fromStatus: (h.from_status as string | null) ?? null,
        toStatus: h.to_status as string,
        fromUrgency: (h.from_urgency as string | null) ?? null,
        toUrgency: (h.to_urgency as string | null) ?? null,
        actorName: h.changed_by_profile_id
          ? (profileNames.get(h.changed_by_profile_id as string) ?? "Guru BK")
          : "Sistem / Pelapor Anonim",
        reason: decryptOptionalField(h.reason_encrypted as string | null),
        createdAt: h.created_at as string,
      })),
      counselors: (counselorsRes.data ?? []).map((c) => ({
        id: c.id as string,
        fullName: profileNames.get(c.profile_id as string) ?? "Guru BK",
        specialization: (c.specialization as string | null) ?? null,
      })),
    },
    { requestId: auth.requestId },
  );
}
