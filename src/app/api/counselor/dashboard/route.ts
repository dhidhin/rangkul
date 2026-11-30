import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
  loadSafeProfileNames,
} from "@/lib/counselor/context";
import { decryptField } from "@/lib/crypto/field-encryption";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const [
    submittedRes,
    inProgressRes,
    unreadMsgRes,
    criticalRes,
    sessionsRes,
  ] = await Promise.all([
    auth.supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted"),
    auth.supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .in("status", ["reviewing", "accepted", "in_progress", "follow_up"]),
    auth.supabase
      .from("case_messages")
      .select("id", { count: "exact", head: true })
      .in("sender_type", ["student", "anonymous_reporter"])
      .eq("is_read_by_counselor", false),
    auth.supabase
      .from("reports")
      .select(
        "id, report_number, status, urgency, is_anonymous, title_encrypted, created_at, categories(name)",
      )
      .eq("urgency", "critical")
      .not("status", "in", "(resolved,closed,rejected)")
      .order("created_at", { ascending: true })
      .limit(10),
    auth.supabase
      .from("counseling_sessions")
      .select(
        "id, mode, status, scheduled_start_at, scheduled_end_at, students(nisn, profile_id)",
      )
      .eq("counselor_teacher_id", ctx.teacherId)
      .in("status", ["requested", "scheduled", "rescheduled"])
      .gte("scheduled_end_at", new Date().toISOString())
      .order("scheduled_start_at", { ascending: true })
      .limit(5),
  ]);

  if (criticalRes.error || sessionsRes.error) {
    return apiError(
      "DASHBOARD_LOAD_FAILED",
      "Gagal memuat dashboard triase Guru BK.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const studentProfileIds = (sessionsRes.data ?? [])
    .map((s) => {
      const stu = s.students as unknown as { profile_id: string | null } | null;
      return stu?.profile_id ?? "";
    })
    .filter(Boolean);
  const nameMap = await loadSafeProfileNames(studentProfileIds);

  const criticalCases = (criticalRes.data ?? []).map((r) => {
    const cat = r.categories as unknown as { name: string } | null;
    return {
      id: r.id as string,
      reportNumber: r.report_number as string,
      status: r.status as string,
      urgency: r.urgency as string,
      isAnonymous: Boolean(r.is_anonymous),
      categoryName: cat?.name ?? "Umum",
      title: decryptField(r.title_encrypted as string),
      createdAt: r.created_at as string,
    };
  });

  const upcomingSessions = (sessionsRes.data ?? []).map((s) => {
    const stu = s.students as unknown as {
      nisn: string;
      profile_id: string | null;
    } | null;
    return {
      id: s.id as string,
      mode: s.mode as string,
      status: s.status as string,
      scheduledStartAt: s.scheduled_start_at as string,
      scheduledEndAt: s.scheduled_end_at as string,
      studentName: stu?.profile_id
        ? (nameMap.get(stu.profile_id) ?? "Siswa")
        : "Siswa",
      studentNisn: stu?.nisn ?? "-",
    };
  });

  return apiSuccess(
    {
      counselor: {
        teacherId: ctx.teacherId,
        isOnDuty: ctx.isOnDuty,
      },
      stats: {
        submittedCount: submittedRes.count ?? 0,
        activeCriticalCount: criticalCases.length,
        inProgressCount: inProgressRes.count ?? 0,
        unreadStudentMessages: unreadMsgRes.count ?? 0,
        upcomingSessionsCount: upcomingSessions.length,
      },
      criticalCases,
      upcomingSessions,
    },
    { requestId: auth.requestId },
  );
}
