import { parseJsonBody } from "@/lib/api/admin-helpers";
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
  encryptField,
  encryptOptionalField,
} from "@/lib/crypto/field-encryption";
import { enqueueCounselingScheduledNotification } from "@/lib/notifications/outbox";
import { writeAuditLog } from "@/lib/security/audit";
import { createCounselingSessionSchema } from "@/lib/validations/counselor";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const [sessionsRes, studentsRes, teachersRes] = await Promise.all([
    auth.supabase
      .from("counseling_sessions")
      .select(
        "id, report_id, student_id, counselor_teacher_id, mode, status, scheduled_start_at, scheduled_end_at, location_or_link_encrypted, topic_encrypted, created_at, students(nisn, profile_id, classes(name))",
      )
      .order("scheduled_start_at", { ascending: false })
      .limit(100),
    auth.supabase
      .from("students")
      .select("id, nisn, profile_id, classes(name)")
      .eq("is_active", true)
      .order("nisn", { ascending: true })
      .limit(200),
    auth.supabase
      .from("teachers")
      .select("id, profile_id")
      .eq("is_counselor", true)
      .eq("is_active", true),
  ]);

  if (sessionsRes.error || studentsRes.error) {
    return apiError(
      "COUNSELING_LOAD_FAILED",
      "Gagal memuat jadwal konseling.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const profileIds = new Set<string>();
  for (const s of studentsRes.data ?? []) {
    if (s.profile_id) profileIds.add(s.profile_id as string);
  }
  for (const t of teachersRes.data ?? []) {
    profileIds.add(t.profile_id as string);
  }
  for (const ses of sessionsRes.data ?? []) {
    const stu = ses.students as unknown as { profile_id: string | null } | null;
    if (stu?.profile_id) profileIds.add(stu.profile_id);
  }

  const nameMap = await loadSafeProfileNames([...profileIds]);
  const counselorNameById = new Map(
    (teachersRes.data ?? []).map((t) => [
      t.id as string,
      nameMap.get(t.profile_id as string) ?? "Guru BK",
    ]),
  );

  const sessions = (sessionsRes.data ?? []).map((s) => {
    const stu = s.students as unknown as {
      nisn: string;
      profile_id: string | null;
      classes: { name: string } | null;
    } | null;

    return {
      id: s.id as string,
      reportId: (s.report_id as string | null) ?? null,
      studentId: s.student_id as string,
      studentName: stu?.profile_id
        ? (nameMap.get(stu.profile_id) ?? "Siswa")
        : `Siswa (${stu?.nisn ?? "-"})`,
      studentNisn: stu?.nisn ?? "-",
      studentClass: stu?.classes?.name ?? "-",
      counselorTeacherId: s.counselor_teacher_id as string,
      counselorName:
        counselorNameById.get(s.counselor_teacher_id as string) ?? "Guru BK",
      isOwner: s.counselor_teacher_id === ctx.teacherId,
      mode: s.mode as string,
      status: s.status as string,
      scheduledStartAt: s.scheduled_start_at as string,
      scheduledEndAt: s.scheduled_end_at as string,
      locationOrLink: decryptField(s.location_or_link_encrypted as string),
      topic: decryptOptionalField(s.topic_encrypted as string | null),
      createdAt: s.created_at as string,
    };
  });

  const students = (studentsRes.data ?? []).map((s) => {
    const cls = s.classes as unknown as { name: string } | null;
    return {
      id: s.id as string,
      nisn: s.nisn as string,
      fullName: s.profile_id
        ? (nameMap.get(s.profile_id as string) ?? `Siswa ${s.nisn as string}`)
        : `Siswa ${s.nisn as string}`,
      className: cls?.name ?? "-",
    };
  });

  return apiSuccess(
    { sessions, students, currentTeacherId: ctx.teacherId },
    { requestId: auth.requestId },
  );
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const body = await parseJsonBody(
    request,
    createCounselingSessionSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const { data: student } = await auth.supabase
    .from("students")
    .select("id, profile_id")
    .eq("id", body.data.student_id)
    .eq("is_active", true)
    .maybeSingle();

  if (!student) {
    return apiError(
      "STUDENT_NOT_FOUND",
      "Siswa tidak ditemukan atau tidak aktif.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const locationEnc = encryptField(body.data.location_or_link);
  const topicEnc = encryptOptionalField(body.data.topic);

  const { data: created, error } = await auth.supabase
    .from("counseling_sessions")
    .insert({
      report_id: body.data.report_id ?? null,
      student_id: student.id,
      counselor_teacher_id: ctx.teacherId,
      mode: body.data.mode,
      status: "scheduled",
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
      "SESSION_CREATE_FAILED",
      "Gagal membuat jadwal sesi konseling.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await enqueueCounselingScheduledNotification({
    sessionId: created.id as string,
    reportId: body.data.report_id ?? null,
    studentProfileId: (student.profile_id as string | null) ?? null,
    scheduledStartAt: created.scheduled_start_at as string,
    mode: body.data.mode,
  });

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_SESSION_SCHEDULED",
    resourceType: "counseling_sessions",
    resourceId: created.id as string,
    metadata: { mode: created.mode },
  });

  return apiSuccess(created, { status: 201, requestId: auth.requestId });
}
