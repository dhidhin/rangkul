import { parseJsonBody, parsePaginationParams } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { generateReportNumber } from "@/lib/crypto/anonymous-token";
import {
  decryptField,
  encryptField,
  encryptOptionalField,
  FieldEncryptionError,
} from "@/lib/crypto/field-encryption";
import { enqueueReportCreatedNotifications } from "@/lib/notifications/outbox";
import { writeAuditLog } from "@/lib/security/audit";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { getActiveStudentForProfile } from "@/lib/student/ownership";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createIdentifiedReportSchema } from "@/lib/validations/student";
import { resolveEffectiveUrgency } from "@/lib/workflows/case-state-machine";
import type { UrgencyLevel } from "@/types/domain";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const parsedQuery = parsePaginationParams(request.url);
  if (!parsedQuery.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Parameter paginasi tidak valid.",
      400,
      parsedQuery.error.flatten(),
      auth.requestId,
    );
  }

  const { page, limit } = parsedQuery.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, count, error } = await auth.supabase
    .from("reports")
    .select(
      "id, report_number, status, urgency, is_emergency, title_encrypted, location_encrypted, incident_at, created_at, categories(name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    return apiError(
      "REPORTS_LOAD_FAILED",
      "Gagal memuat daftar laporan siswa.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const items = (data ?? []).map((r) => {
    const cat = r.categories as unknown as { name: string } | null;
    return {
      id: r.id as string,
      reportNumber: r.report_number as string,
      categoryName: cat?.name ?? "Umum",
      status: r.status as string,
      urgency: r.urgency as string,
      isEmergency: Boolean(r.is_emergency),
      title: decryptField(r.title_encrypted as string),
      location: decryptField(r.location_encrypted as string),
      incidentAt: r.incident_at as string,
      createdAt: r.created_at as string,
    };
  });

  return apiSuccess(items, {
    requestId: auth.requestId,
    pagination: { page, limit, total: count ?? 0 },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const rateCheck = await getRateLimiter().consume(
    `student-report:${auth.user.id}`,
    "PUBLIC_ANON_SUBMIT",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak pengaduan dikirim dalam waktu singkat. Silakan coba sebentar lagi.",
      429,
      undefined,
      auth.requestId,
    );
  }

  const student = await getActiveStudentForProfile(auth.supabase, auth.user.id);
  if (!student) {
    return apiError(
      "STUDENT_PROFILE_UNLINKED",
      "Akun Anda belum ditautkan ke data induk siswa aktif. Hubungi Admin sekolah atau gunakan jalur laporan anonim.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const body = await parseJsonBody(
    request,
    createIdentifiedReportSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const admin = createSupabaseAdminClient();
  const { data: category, error: catError } = await admin
    .from("categories")
    .select("id, name, default_urgency, is_active")
    .eq("id", body.data.category_id)
    .eq("is_active", true)
    .maybeSingle();

  if (catError || !category) {
    return apiError(
      "INVALID_CATEGORY",
      "Kategori pengaduan tidak ditemukan atau sudah nonaktif.",
      400,
      undefined,
      auth.requestId,
    );
  }

  let titleEnc: { ciphertext: string; keyId: string };
  let chronologyEnc: { ciphertext: string; keyId: string };
  let locationEnc: { ciphertext: string; keyId: string };
  let contactEnc: { ciphertext: string; keyId: string } | null;
  let encryptedParties: Array<{
    party_role: string;
    name_encrypted: string;
    class_or_relation_encrypted: string | null;
    notes_encrypted: string | null;
    encryption_key_id: string;
  }>;

  try {
    titleEnc = encryptField(body.data.title);
    chronologyEnc = encryptField(body.data.chronology);
    locationEnc = encryptField(body.data.location);
    contactEnc = encryptOptionalField(body.data.reporter_contact);
    encryptedParties = body.data.parties.map((p) => {
      const nameEnc = encryptField(p.name);
      const relEnc = encryptOptionalField(p.class_or_relation);
      const notesEnc = encryptOptionalField(p.notes);
      return {
        party_role: p.party_role,
        name_encrypted: nameEnc.ciphertext,
        class_or_relation_encrypted: relEnc?.ciphertext ?? null,
        notes_encrypted: notesEnc?.ciphertext ?? null,
        encryption_key_id: nameEnc.keyId,
      };
    });
  } catch (err) {
    if (err instanceof FieldEncryptionError) {
      return apiError(
        "SERVER_CRYPTO_UNAVAILABLE",
        "Layanan enkripsi server belum dikonfigurasi.",
        503,
        undefined,
        auth.requestId,
      );
    }
    throw err;
  }

  const effectiveUrgency = resolveEffectiveUrgency(
    category.default_urgency as UrgencyLevel,
    body.data.is_emergency,
  );

  let reportNumber = generateReportNumber();
  let createdReportId: string | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: inserted, error: insertError } = await admin
      .from("reports")
      .insert({
        report_number: reportNumber,
        category_id: category.id,
        reported_class_id: body.data.reported_class_id ?? student.classId,
        is_anonymous: false,
        status: "submitted",
        urgency: effectiveUrgency,
        is_emergency: body.data.is_emergency,
        title_encrypted: titleEnc.ciphertext,
        chronology_encrypted: chronologyEnc.ciphertext,
        location_encrypted: locationEnc.ciphertext,
        encryption_key_id: titleEnc.keyId,
        incident_at: new Date(body.data.incident_at).toISOString(),
      })
      .select("id")
      .single();

    if (!insertError && inserted) {
      createdReportId = inserted.id as string;
      break;
    }

    if (insertError?.code === "23505") {
      reportNumber = generateReportNumber();
      continue;
    }

    return apiError(
      "REPORT_CREATE_FAILED",
      "Gagal menyimpan laporan pengaduan.",
      500,
      undefined,
      auth.requestId,
    );
  }

  if (!createdReportId) {
    return apiError(
      "REPORT_NUMBER_COLLISION",
      "Gagal menghasilkan nomor laporan unik.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const { error: identityError } = await admin.from("report_identities").insert({
    report_id: createdReportId,
    student_id: student.id,
    profile_id: auth.user.id,
    reporter_contact_encrypted: contactEnc?.ciphertext ?? null,
    encryption_key_id: contactEnc?.keyId ?? null,
  });

  if (identityError) {
    await admin.from("reports").delete().eq("id", createdReportId);
    return apiError(
      "REPORT_IDENTITY_FAILED",
      "Gagal menautkan identitas pelapor dengan aman.",
      500,
      undefined,
      auth.requestId,
    );
  }

  if (encryptedParties.length > 0) {
    await admin.from("report_parties").insert(
      encryptedParties.map((p) => ({
        report_id: createdReportId,
        ...p,
      })),
    );
  }

  await Promise.all([
    admin.from("case_status_history").insert({
      report_id: createdReportId,
      from_status: null,
      to_status: "submitted",
      from_urgency: null,
      to_urgency: effectiveUrgency,
      changed_by_profile_id: auth.user.id,
    }),
    admin.from("consent_records").insert({
      profile_id: auth.user.id,
      report_id: createdReportId,
      consent_type: "report_submission",
      policy_version: "v1.0",
      granted: true,
    }),
  ]);

  await enqueueReportCreatedNotifications({
    reportId: createdReportId,
    reportNumber,
    categoryName: category.name as string,
    urgency: effectiveUrgency,
    isEmergency: body.data.is_emergency,
  });

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "STUDENT_REPORT_CREATED",
    resourceType: "reports",
    resourceId: createdReportId,
    metadata: {
      urgency: effectiveUrgency,
      is_emergency: body.data.is_emergency,
    },
  });

  return apiSuccess(
    {
      reportId: createdReportId,
      reportNumber,
      urgency: effectiveUrgency,
      isEmergency: body.data.is_emergency,
    },
    { status: 201, requestId: auth.requestId },
  );
}
