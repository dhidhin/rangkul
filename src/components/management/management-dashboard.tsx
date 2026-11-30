"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Lock,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { UrgencyBadge } from "@/components/shared/status-badge";
import type {
  ManagementCategoryStat,
  ManagementClassStat,
  ManagementOverviewStats,
  ManagementSlaStat,
  ManagementTrendStat,
} from "@/types/database";
import type { ManagementGranularity } from "@/lib/management/query";

interface DashboardState {
  overview: ManagementOverviewStats;
  categories: ManagementCategoryStat[];
  classes: ManagementClassStat[];
  trends: ManagementTrendStat[];
  sla: ManagementSlaStat[];
}

function buildQueryString(
  from: string,
  to: string,
  granularity: ManagementGranularity,
  extra?: Record<string, string>,
): string {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  params.set("granularity", granularity);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, v);
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function formatDateLabel(isoDate: string, granularity: ManagementGranularity): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return isoDate.slice(0, 10);
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: granularity === "week" ? "2-digit" : undefined,
    month: "short",
    year: "numeric",
  }).format(d);
}

function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || Number.isNaN(minutes)) {
    return "Belum ada data";
  }
  if (minutes < 60) {
    return `${minutes.toFixed(1)} menit`;
  }
  const hours = minutes / 60;
  return `${hours.toFixed(1)} jam`;
}

export function ManagementDashboard() {
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [granularityInput, setGranularityInput] =
    useState<ManagementGranularity>("month");

  const [appliedFilter, setAppliedFilter] = useState<{
    from: string;
    to: string;
    granularity: ManagementGranularity;
    tick: number;
  }>({
    from: "",
    to: "",
    granularity: "month",
    tick: 0,
  });

  const [data, setData] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"csv" | "pdf" | null>(
    null,
  );
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const baseQuery = buildQueryString(
      appliedFilter.from,
      appliedFilter.to,
      appliedFilter.granularity,
    );

    Promise.all([
      apiFetch<{ overview: ManagementOverviewStats }>(
        `/api/management/overview${baseQuery}`,
      ),
      apiFetch<{ categories: ManagementCategoryStat[] }>(
        `/api/management/stats/categories${baseQuery}`,
      ),
      apiFetch<{ classes: ManagementClassStat[] }>(
        `/api/management/stats/classes${baseQuery}`,
      ),
      apiFetch<{ trends: ManagementTrendStat[] }>(
        `/api/management/stats/trends${baseQuery}`,
      ),
      apiFetch<{ sla: ManagementSlaStat[] }>(
        `/api/management/stats/response-times${baseQuery}`,
      ),
    ])
      .then(([overviewRes, catRes, classRes, trendRes, slaRes]) => {
        if (!active) return;
        setData({
          overview: overviewRes.data.overview,
          categories: catRes.data.categories,
          classes: classRes.data.classes,
          trends: trendRes.data.trends,
          sla: slaRes.data.sla,
        });
        setErrorMessage(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat data agregat manajemen.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedFilter]);

  function handleApplyFilter(event: React.FormEvent) {
    event.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setExportMessage(null);
      setErrorMessage(
        "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
      );
      return;
    }
    setErrorMessage(null);
    setExportMessage(null);
    setLoading(true);
    setAppliedFilter((prev) => ({
      from: fromInput,
      to: toInput,
      granularity: granularityInput,
      tick: prev.tick + 1,
    }));
  }

  function handleResetFilter() {
    setFromInput("");
    setToInput("");
    setGranularityInput("month");
    setErrorMessage(null);
    setExportMessage(null);
    setLoading(true);
    setAppliedFilter((prev) => ({
      from: "",
      to: "",
      granularity: "month",
      tick: prev.tick + 1,
    }));
  }

  function handleRetry() {
    setErrorMessage(null);
    setLoading(true);
    setAppliedFilter((prev) => ({ ...prev, tick: prev.tick + 1 }));
  }

  async function handleExport(format: "csv" | "pdf") {
    setExportingFormat(format);
    setExportMessage(null);
    try {
      const qs = buildQueryString(
        appliedFilter.from,
        appliedFilter.to,
        appliedFilter.granularity,
        { format },
      );
      const response = await fetch(`/api/management/export${qs}`, {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          body?.error?.message ?? `Gagal mengekspor berkas ${format.toUpperCase()}.`,
        );
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const dateStamp = new Date().toISOString().slice(0, 10);
      anchor.href = objectUrl;
      anchor.download = `rangkul-statistik-agregat-${dateStamp}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      setExportMessage(
        `Laporan agregat ${format.toUpperCase()} berhasil diunduh dan tercatat di log audit.`,
      );
    } catch (err) {
      setExportMessage(
        err instanceof Error ? err.message : "Gagal mengekspor laporan.",
      );
    } finally {
      setExportingFormat(null);
    }
  }

  const maxCategoryCount = useMemo(
    () =>
      Math.max(
        1,
        ...(data?.categories.map((c) => c.total_count) ?? [1]),
      ),
    [data],
  );

  const maxClassCount = useMemo(
    () => Math.max(1, ...(data?.classes.map((c) => c.total_count) ?? [1])),
    [data],
  );

  const maxTrendCount = useMemo(
    () =>
      Math.max(
        1,
        ...(data?.trends.map((t) =>
          Math.max(t.submitted_count, t.resolved_count),
        ) ?? [1]),
      ),
    [data],
  );

  const resolutionRate = useMemo(() => {
    if (!data || data.overview.total_reports === 0) return 0;
    return Math.round(
      (data.overview.resolved_reports / data.overview.total_reports) * 100,
    );
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Privacy & Access Boundary Banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#BFDBFE] bg-[#EAF2FF] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#142B4A] sm:text-lg">
              Statistik Agregat Perlindungan Siswa &amp; Evaluasi SLA
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-[#1E3A8A] sm:text-sm">
              Seluruh metrik dihitung melalui fungsi agregasi aman. Detail kasus
              individual, identitas pelapor, dan catatan konseling privat tidak
              pernah diekspos, serta kelas dengan &lt; 3 laporan otomatis
              digabung (<em>k-anonymity</em>).
            </p>
          </div>
        </div>
        <Badge variant="neutral" className="w-fit shrink-0 bg-white">
          <Lock className="mr-1 h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          <span>Minimum k = 3</span>
        </Badge>
      </div>

      {/* Filter & Export Bar */}
      <Card>
        <CardContent className="pt-5">
          <form
            onSubmit={handleApplyFilter}
            className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end"
          >
            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="mgt-from">Dari Tanggal</Label>
              <Input
                id="mgt-from"
                type="date"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="mgt-to">Sampai Tanggal</Label>
              <Input
                id="mgt-to"
                type="date"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="mgt-granularity">Granularitas Tren</Label>
              <Select
                id="mgt-granularity"
                value={granularityInput}
                onChange={(e) =>
                  setGranularityInput(
                    e.target.value === "week" ? "week" : "month",
                  )
                }
              >
                <option value="month">Bulanan</option>
                <option value="week">Mingguan</option>
              </Select>
            </div>
            <div className="flex flex-wrap gap-2 md:col-span-4 md:justify-end">
              <Button type="submit" size="sm" disabled={loading}>
                <Filter className="h-4 w-4" aria-hidden="true" />
                <span>Terapkan</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilter}
                disabled={loading}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Reset</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExport("csv")}
                disabled={loading || exportingFormat !== null}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>
                  {exportingFormat === "csv" ? "Mengunduh..." : "Export CSV"}
                </span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleExport("pdf")}
                disabled={loading || exportingFormat !== null}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>
                  {exportingFormat === "pdf" ? "Mengunduh..." : "Export PDF"}
                </span>
              </Button>
            </div>
          </form>

          {exportMessage ? (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#142B4A]"
            >
              <Download className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              <span>{exportMessage}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {errorMessage ? (
        <ErrorState
          title="Gagal memuat statistik manajemen"
          message={errorMessage}
          onRetry={handleRetry}
        />
      ) : loading || !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <Card key={item}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-28" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="mt-2 h-3 w-36" />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      ) : (
        <>
          {/* 4 Executive KPI Cards */}
          <section
            aria-label="Ringkasan KPI"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Total Pengaduan</CardDescription>
                <BarChart3 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-[#142B4A]">
                  {data.overview.total_reports}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {data.overview.open_reports} kasus masih aktif ditangani
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Tingkat Penyelesaian</CardDescription>
                <CheckCircle2
                  className="h-4 w-4 text-[#16A36A]"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-[#16A36A]">
                  {resolutionRate}%
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {data.overview.resolved_reports} dari{" "}
                  {data.overview.total_reports} laporan selesai
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Laporan Kritis</CardDescription>
                <AlertTriangle
                  className="h-4 w-4 text-[#DC2626]"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-[#DC2626]">
                  {data.overview.critical_reports}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  Memerlukan respons darurat target &le; 15 menit
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Rata-Rata Respons Pertama</CardDescription>
                <Clock className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-[#142B4A]">
                  {formatDurationMinutes(
                    data.overview.avg_first_response_minutes,
                  )}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  Rata-rata selesai:{" "}
                  {data.overview.avg_resolution_hours !== null
                    ? `${data.overview.avg_resolution_hours} jam`
                    : "Belum ada data"}
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Category Breakdown & k-Anonymity Class Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Statistik per Kategori</CardTitle>
                <CardDescription>
                  Distribusi volume laporan, penyelesaian, dan kasus kritis tiap
                  kategori.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.categories.length === 0 ? (
                  <EmptyState
                    title="Belum ada statistik kategori"
                    description="Tidak ada pengaduan tercatat pada rentang tanggal yang dipilih."
                  />
                ) : (
                  <div className="space-y-4">
                    {data.categories.map((cat) => {
                      const pct = Math.round(
                        (cat.total_count / maxCategoryCount) * 100,
                      );
                      return (
                        <div key={cat.category_id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-[#142B4A]">
                              {cat.category_name}
                            </span>
                            <div className="flex items-center gap-2 text-xs text-[#475569]">
                              <span>{cat.total_count} laporan</span>
                              <Badge variant="success">
                                {cat.resolved_count} selesai
                              </Badge>
                              {cat.critical_count > 0 ? (
                                <Badge variant="critical">
                                  {cat.critical_count} kritis
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAF2FF]">
                            <div
                              className="h-full rounded-full bg-[#2563EB] transition-all"
                              style={{ width: `${Math.max(pct, cat.total_count > 0 ? 6 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Statistik per Kelas (k-Anonymity &ge; 3)</CardTitle>
                <CardDescription>
                  Kelas dengan kurang dari 3 laporan otomatis digabung ke dalam
                  kelompok anonim demi mencegah re-identifikasi siswa.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.classes.length === 0 ? (
                  <EmptyState
                    title="Belum ada data per kelas"
                    description="Belum ada laporan pada rentang tanggal yang dipilih."
                  />
                ) : (
                  <div className="space-y-4">
                    {data.classes.map((cls) => {
                      const pct = Math.round(
                        (cls.total_count / maxClassCount) * 100,
                      );
                      return (
                        <div
                          key={`${cls.class_label}-${cls.is_suppressed}`}
                          className="space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#142B4A]">
                                {cls.class_label}
                              </span>
                              {cls.is_suppressed ? (
                                <Badge variant="warning">
                                  Digabung (k &lt; 3)
                                </Badge>
                              ) : cls.grade_level ? (
                                <Badge variant="neutral">
                                  Tingkat {cls.grade_level}
                                </Badge>
                              ) : null}
                            </div>
                            <span className="text-xs font-semibold text-[#475569]">
                              {cls.total_count} laporan
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                cls.is_suppressed ? "bg-[#D97706]" : "bg-[#142B4A]"
                              }`}
                              style={{ width: `${Math.max(pct, 6)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Period Trends */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp
                      className="h-5 w-5 text-[#2563EB]"
                      aria-hidden="true"
                    />
                    <span>
                      Tren Pengaduan (
                      {appliedFilter.granularity === "week"
                        ? "Mingguan"
                        : "Bulanan"}
                      )
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Perbandingan jumlah laporan masuk dan laporan selesai pada
                    setiap periode.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#2563EB]" />
                    Masuk
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#16A36A]" />
                    Selesai
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {data.trends.length === 0 ? (
                <EmptyState
                  title="Belum ada tren periode"
                  description="Belum terdapat data pengaduan pada rentang waktu yang dipilih."
                />
              ) : (
                <div className="space-y-4">
                  {data.trends.map((item) => {
                    const submittedPct = Math.round(
                      (item.submitted_count / maxTrendCount) * 100,
                    );
                    const resolvedPct = Math.round(
                      (item.resolved_count / maxTrendCount) * 100,
                    );
                    return (
                      <div
                        key={item.period_start}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                      >
                        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#142B4A]">
                          <span>
                            {formatDateLabel(
                              item.period_start,
                              appliedFilter.granularity,
                            )}
                          </span>
                          <span className="text-[#475569]">
                            Masuk: {item.submitted_count} • Selesai:{" "}
                            {item.resolved_count}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                            <div
                              className="h-full rounded-full bg-[#2563EB]"
                              style={{
                                width: `${Math.max(
                                  submittedPct,
                                  item.submitted_count > 0 ? 4 : 0,
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                            <div
                              className="h-full rounded-full bg-[#16A36A]"
                              style={{
                                width: `${Math.max(
                                  resolvedPct,
                                  item.resolved_count > 0 ? 4 : 0,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* SLA Response Time Evaluation Table */}
          <Card>
            <CardHeader>
              <CardTitle>Evaluasi Kepatuhan SLA Waktu Respons</CardTitle>
              <CardDescription>
                Kinerja respons awal guru BK dibandingkan target waktu sesuai
                tingkat urgensi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tingkat Urgensi</TableHead>
                    <TableHead>Target SLA</TableHead>
                    <TableHead>Total Laporan</TableHead>
                    <TableHead>Sudah Direspons</TableHead>
                    <TableHead>Sesuai SLA</TableHead>
                    <TableHead>Rata-Rata Respons</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.sla.map((row) => {
                    const slaPct =
                      row.responded_reports > 0
                        ? Math.round(
                            (row.within_sla_count / row.responded_reports) *
                              100,
                          )
                        : null;
                    return (
                      <TableRow key={row.urgency}>
                        <TableCell>
                          <UrgencyBadge urgency={row.urgency} />
                        </TableCell>
                        <TableCell className="text-[#475569]">
                          &le; {formatDurationMinutes(row.sla_target_minutes)}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {row.total_reports}
                        </TableCell>
                        <TableCell>{row.responded_reports}</TableCell>
                        <TableCell>
                          {slaPct === null ? (
                            <span className="text-xs text-[#64748B]">-</span>
                          ) : (
                            <Badge
                              variant={
                                slaPct >= 80
                                  ? "success"
                                  : slaPct >= 50
                                    ? "warning"
                                    : "critical"
                              }
                            >
                              {row.within_sla_count}/{row.responded_reports} (
                              {slaPct}%)
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-medium">
                          {formatDurationMinutes(row.avg_response_minutes)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
