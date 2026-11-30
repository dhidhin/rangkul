import { parsePaginationParams } from "@/lib/api/admin-helpers";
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

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() ?? "";
  const urgency = searchParams.get("urgency")?.trim() ?? "";
  const categoryId = searchParams.get("categoryId")?.trim() ?? "";
  const isAnonymous = searchParams.get("isAnonymous")?.trim() ?? "";
  const assignedToMe = searchParams.get("assignedToMe") === "true";

  let assignedReportIds: string[] | null = null;
  if (assignedToMe) {
    const { data: myAssignments } = await auth.supabase
      .from("case_assignments")
      .select("report_id")
      .eq("counselor_teacher_id", ctx.teacherId)
      .eq("is_active", true);
    assignedReportIds = (myAssignments ?? []).map(
      (a) => a.report_id as string,
    );
    if (assignedReportIds.length === 0) {
      return apiSuccess(
        { items: [], categories: [], counselors: [] },
        {
          requestId: auth.requestId,
          pagination: {
            page: parsedQuery.data.page,
            limit: parsedQuery.data.limit,
            total: 0,
          },
        },
      );
    }
  }

  const { page, limit, search } = parsedQuery.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = auth.supabase
    .from("reports")
    .select(
      "id, report_number, category_id, is_anonymous, status, urgency, is_emergency, title_encrypted, incident_at, first_responded_at, created_at, categories(name), case_assignments(counselor_teacher_id, is_primary, is_active)",
      { count: "exact" },
    )
    .order("is_emergency", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status) query = query.eq("status", status);
  if (urgency) query = query.eq("urgency", urgency);
  if (categoryId) query = query.eq("category_id", categoryId);
  if (isAnonymous === "true") query = query.eq("is_anonymous", true);
  if (isAnonymous === "false") query = query.eq("is_anonymous", false);
  if (search) query = query.ilike("report_number", `%${search}%`);
  if (assignedReportIds) query = query.in("id", assignedReportIds);

  const [reportsRes, catRes, counselorsRes] = await Promise.all([
    query,
    auth.supabase
      .from("categories")
      .select("id, name")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    auth.supabase
      .from("teachers")
      .select("id, profile_id, specialization")
      .eq("is_counselor", true)
      .eq("is_active", true),
  ]);

  if (reportsRes.error) {
    return apiError(
      "REPORTS_LOAD_FAILED",
      "Gagal memuat daftar laporan kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const counselorProfileIds = (counselorsRes.data ?? []).map(
    (c) => c.profile_id as string,
  );
  const nameMap = await loadSafeProfileNames(counselorProfileIds);
  const teacherNameById = new Map(
    (counselorsRes.data ?? []).map((c) => [
      c.id as string,
      nameMap.get(c.profile_id as string) ?? "Guru BK",
    ]),
  );

  const items = (reportsRes.data ?? []).map((r) => {
    const cat = r.categories as unknown as { name: string } | null;
    const assignments = (r.case_assignments ?? []) as Array<{
      counselor_teacher_id: string;
      is_primary: boolean;
      is_active: boolean;
    }>;
    const primary = assignments.find((a) => a.is_active && a.is_primary);
    return {
      id: r.id as string,
      reportNumber: r.report_number as string,
      categoryName: cat?.name ?? "Umum",
      isAnonymous: Boolean(r.is_anonymous),
      status: r.status as string,
      urgency: r.urgency as string,
      isEmergency: Boolean(r.is_emergency),
      title: decryptField(r.title_encrypted as string),
      incidentAt: r.incident_at as string,
      firstRespondedAt: (r.first_responded_at as string | null) ?? null,
      createdAt: r.created_at as string,
      primaryCounselorName: primary
        ? (teacherNameById.get(primary.counselor_teacher_id) ?? "Guru BK")
        : null,
    };
  });

  return apiSuccess(
    {
      items,
      categories: catRes.data ?? [],
      counselors: (counselorsRes.data ?? []).map((c) => ({
        id: c.id as string,
        fullName: nameMap.get(c.profile_id as string) ?? "Guru BK",
        specialization: (c.specialization as string | null) ?? null,
      })),
    },
    {
      requestId: auth.requestId,
      pagination: { page, limit, total: reportsRes.count ?? 0 },
    },
  );
}
