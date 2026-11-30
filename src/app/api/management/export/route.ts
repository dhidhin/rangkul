import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { apiError } from "@/lib/api/response";
import { parseManagementRange } from "@/lib/management/query";
import {
  fetchManagementCategoryStats,
  fetchManagementClassStats,
  fetchManagementOverview,
  fetchManagementSlaMetrics,
  fetchManagementTrends,
} from "@/lib/management/rpc";
import {
  buildAggregateCsv,
  buildAggregatePdfBuffer,
  type ManagementAggregateSnapshot,
} from "@/lib/management/export-builder";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { writeAuditLog } from "@/lib/security/audit";

const exportFormatSchema = z.enum(["csv", "pdf"]);

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["management"] });
  if (!auth.ok) {
    return auth.response;
  }

  const parsedUrl = new URL(request.url);
  const rawFormat = parsedUrl.searchParams.get("format") ?? "csv";
  const formatCheck = exportFormatSchema.safeParse(rawFormat);
  if (!formatCheck.success) {
    return apiError(
      "INVALID_EXPORT_FORMAT",
      "Format export harus berupa 'csv' atau 'pdf'.",
      400,
      undefined,
      auth.requestId,
    );
  }

  const parsedRange = parseManagementRange(request.url);
  if (!parsedRange.ok) {
    return apiError(
      "INVALID_QUERY",
      parsedRange.message,
      400,
      undefined,
      auth.requestId,
    );
  }

  const rateLimit = await getRateLimiter().consume(
    `mgt-export:${auth.user.id}`,
    "ADMIN_EXPORT",
  );
  if (!rateLimit.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak permintaan ekspor laporan. Coba lagi sebentar.",
      429,
      { resetAt: rateLimit.resetAt },
      auth.requestId,
    );
  }

  try {
    const [overview, categories, classes, trends, sla] = await Promise.all([
      fetchManagementOverview(
        auth.supabase,
        parsedRange.data.from,
        parsedRange.data.to,
      ),
      fetchManagementCategoryStats(
        auth.supabase,
        parsedRange.data.from,
        parsedRange.data.to,
      ),
      fetchManagementClassStats(
        auth.supabase,
        parsedRange.data.from,
        parsedRange.data.to,
      ),
      fetchManagementTrends(
        auth.supabase,
        parsedRange.data.from,
        parsedRange.data.to,
        parsedRange.data.granularity,
      ),
      fetchManagementSlaMetrics(
        auth.supabase,
        parsedRange.data.from,
        parsedRange.data.to,
      ),
    ]);

    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.slice(0, 10);
    const snapshot: ManagementAggregateSnapshot = {
      generatedAtIso: nowIso,
      fromLabel: parsedRange.data.rawFrom ?? "Awal Pencatatan",
      toLabel: parsedRange.data.rawTo ?? dateStamp,
      granularity: parsedRange.data.granularity,
      overview,
      categories,
      classes,
      trends,
      sla,
    };

    await writeAuditLog({
      actorProfileId: auth.user.id,
      actorRole: auth.user.role,
      action: "MANAGEMENT_AGGREGATE_EXPORTED",
      resourceType: "management_analytics",
      metadata: {
        format: formatCheck.data,
        from: parsedRange.data.rawFrom,
        to: parsedRange.data.rawTo,
        granularity: parsedRange.data.granularity,
        totalReports: overview.total_reports,
      },
    });

    if (formatCheck.data === "csv") {
      const csv = buildAggregateCsv(snapshot);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="rangkul-statistik-agregat-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "x-request-id": auth.requestId,
        },
      });
    }

    const pdfBuffer = buildAggregatePdfBuffer(snapshot);
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="rangkul-statistik-agregat-${dateStamp}.pdf"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "x-request-id": auth.requestId,
      },
    });
  } catch (err) {
    return apiError(
      "MANAGEMENT_EXPORT_FAILED",
      err instanceof Error ? err.message : "Gagal mengekspor laporan agregat.",
      500,
      undefined,
      auth.requestId,
    );
  }
}
