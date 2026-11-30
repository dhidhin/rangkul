import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { decryptField } from "@/lib/crypto/field-encryption";
import { getActiveStudentForProfile } from "@/lib/student/ownership";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["student"] });
  if (!auth.ok) return auth.response;

  const student = await getActiveStudentForProfile(auth.supabase, auth.user.id);

  const [reportsRes, unreadRes, sessionsRes] = await Promise.all([
    auth.supabase
      .from("reports")
      .select(
        "id, report_number, status, urgency, is_emergency, title_encrypted, created_at, categories(name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .limit(5),
    auth.supabase
      .from("case_messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_type", "counselor")
      .eq("is_read_by_reporter", false),
    auth.supabase
      .from("counseling_sessions")
      .select(
        "id, mode, status, scheduled_start_at, scheduled_end_at, location_or_link_encrypted",
      )
      .in("status", ["requested", "scheduled", "rescheduled"])
      .gte("scheduled_end_at", new Date().toISOString())
      .order("scheduled_start_at", { ascending: true })
      .limit(5),
  ]);

  if (reportsRes.error || sessionsRes.error) {
    return apiError(
      "DASHBOARD_LOAD_FAILED",
      "Gagal memuat ringkasan dashboard siswa.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const recentReports = (reportsRes.data ?? []).map((r) => {
    const cat = r.categories as unknown as { name: string } | null;
    return {
      id: r.id as string,
      reportNumber: r.report_number as string,
      categoryName: cat?.name ?? "Umum",
      status: r.status as string,
      urgency: r.urgency as string,
      isEmergency: Boolean(r.is_emergency),
      title: decryptField(r.title_encrypted as string),
      createdAt: r.created_at as string,
    };
  });

  const upcomingSessions = (sessionsRes.data ?? []).map((s) => ({
    id: s.id as string,
    mode: s.mode as string,
    status: s.status as string,
    scheduledStartAt: s.scheduled_start_at as string,
    scheduledEndAt: s.scheduled_end_at as string,
    locationOrLink: decryptField(s.location_or_link_encrypted as string),
  }));

  return apiSuccess(
    {
      student: student
        ? {
            id: student.id,
            nisn: student.nisn,
            classId: student.classId,
            className: student.className,
          }
        : null,
      stats: {
        totalReports: reportsRes.count ?? recentReports.length,
        unreadMessages: unreadRes.count ?? 0,
        upcomingSessionsCount: upcomingSessions.length,
      },
      recentReports,
      upcomingSessions,
    },
    { requestId: auth.requestId },
  );
}
