import { parseJsonBody } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  decryptField,
  decryptOptionalField,
  encryptField,
  encryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import {
  assertStudentOwnsReport,
  getActiveStudentForProfile,
} from "@/lib/student/ownership";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requestCounselingSessionSchema } from "@/lib/validations/student";

async function loadActiveCounselorDirectory(): Promise<
  Array<{ id: string; profileId: string; fullName: string; specialization: string | null }>
> {
  const admin = createSupabaseAdminClient();
  const { data: teachers } = await admin
    .from("teachers")
    .select("id, profile_id, specialization")
    .eq("is_counselor", true)
    .eq("is_active", true);

  if (!teachers || teachers.length === 0) {
    return [];
  }

  const profileIds = teachers.map((t) => t.profile_id as string);
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, is_active")
    .in("id", profileIds)
    .eq("role", "counselor")
    .eq("is_active", true);

  const nameByProfile = new Map(
    (profiles ?? []).map((p) => [p.id as string, p.full_name as string]),
  );

  return teachers
    .filter((t) => nameByProfile.has(t.profile_id as string))
    .map((t) => ({
      id: t.id as string,
      profileId: t.profile_id as string,
      fullName: nameByProfile.get(t.profile_id as string) ?? "Guru BK",
      specialization: (t.specialization as string | null) ?? null,
    }));
}

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const [sessionsRes, counselors] = await Promise.all([
    auth.supabase
      .from("counseling_sessions")
      .select(
        "id, report_id, counselor_teacher_id, mode, status, scheduled_start_at, scheduled_end_at, location_or_link_encrypted, topic_encrypted, created_at",
      )
      .order("scheduled_start_at", { ascending: false })
      .limit(50),
    loadActiveCounselorDirectory(),
  ]);

  if (sessionsRes.error) {
    return apiError(
      "COUNSELING_LOAD_FAILED",
      "Gagal memuat jadwal konseling siswa.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const counselorNameById = new Map(
    counselors.map((c) => [c.id, c.fullName]),
  );

  const sessions = (sessionsRes.data ?? []).map((s) => ({
    id: s.id as string,
    reportId: (s.report_id as string | null) ?? null,
    counselorTeacherId: s.counselor_teacher_id as string,
    counselorName:
      counselorNameById.get(s.counselor_teacher_id as string) ?? "Guru BK",
    mode: s.mode as string,
    status: s.status as string,
    scheduledStartAt: s.scheduled_start_at as string,
    scheduledEndAt: s.scheduled_end_at as string,
    locationOrLink: decryptField(s.location_or_link_encrypted as string),
    topic: decryptOptionalField(s.topic_encrypted as string | null),
    createdAt: s.created_at as string,
  }));

  return apiSuccess(
    {
      sessions,
      counselors: counselors.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        specialization: c.specialization,
      })),
    },
    { requestId: auth.requestId },
  );
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const student = await getActiveStudentForProfile(auth.supabase, auth.user.id);
  if (!student) {
    return apiError(
      "STUDENT_PROFILE_UNLINKED",
      "Akun Anda belum ditautkan ke data induk siswa aktif.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const body = await parseJsonBody(
    request,
    requestCounselingSessionSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  if (body.data.report_id) {
    const owns = await assertStudentOwnsReport(
      auth.supabase,
      body.data.report_id,
      auth.user.id,
    );
    if (!owns) {
      return apiError(
        "REPORT_NOT_FOUND",
        "Laporan yang ditautkan tidak ditemukan.",
        404,
        undefined,
        auth.requestId,
      );
    }
  }

  const counselors = await loadActiveCounselorDirectory();
  const selectedCounselor = counselors.find(
    (c) => c.id === body.data.counselor_teacher_id,
  );
  if (!selectedCounselor) {
    return apiError(
      "COUNSELOR_NOT_FOUND",
      "Guru BK yang dipilih tidak ditemukan atau tidak aktif.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const locationPlaceholder =
    body.data.mode === "online"
      ? "Tautan pertemuan daring akan dikonfirmasi oleh Guru BK."
      : "Ruang BK Sekolah (menunggu konfirmasi waktu oleh Guru BK).";

  const locationEnc = encryptField(locationPlaceholder);
  const topicEnc = encryptOptionalField(body.data.topic);

  const { data: created, error } = await auth.supabase
    .from("counseling_sessions")
    .insert({
      report_id: body.data.report_id ?? null,
      student_id: student.id,
      counselor_teacher_id: selectedCounselor.id,
      mode: body.data.mode,
      status: "requested",
      scheduled_start_at: new Date(body.data.scheduled_start_at).toISOString(),
      scheduled_end_at: new Date(body.data.scheduled_end_at).toISOString(),
      location_or_link_encrypted: locationEnc.ciphertext,
      topic_encrypted: topicEnc?.ciphertext ?? null,
      encryption_key_id: locationEnc.keyId,
      created_by_profile_id: auth.user.id,
    })
    .select("id, mode, status, scheduled_start_at, scheduled_end_at")
    .single();

  if (error || !created) {
    return apiError(
      "COUNSELING_CREATE_FAILED",
      "Gagal mengajukan jadwal konseling.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const admin = createSupabaseAdminClient();
  await Promise.all([
    auth.supabase.from("consent_records").insert({
      profile_id: auth.user.id,
      report_id: body.data.report_id ?? null,
      consent_type: "counseling_service",
      policy_version: "v1.0",
      granted: true,
    }),
    admin.from("notifications").insert({
      recipient_profile_id: selectedCounselor.profileId,
      report_id: body.data.report_id ?? null,
      event_type: "counseling_scheduled",
      title: "Permintaan Sesi Konseling Baru",
      body: "Seorang siswa mengajukan permintaan sesi konseling. Silakan tinjau di Workspace BK.",
    }),
  ]);

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "STUDENT_COUNSELING_REQUESTED",
    resourceType: "counseling_sessions",
    resourceId: created.id as string,
    metadata: { mode: created.mode },
  });

  return apiSuccess(
    {
      id: created.id as string,
      counselorName: selectedCounselor.fullName,
      mode: created.mode as string,
      status: created.status as string,
      scheduledStartAt: created.scheduled_start_at as string,
      scheduledEndAt: created.scheduled_end_at as string,
      locationOrLink: locationPlaceholder,
    },
    { status: 201, requestId: auth.requestId },
  );
}
