"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  CalendarHeart,
  ClipboardList,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  CounselingMode,
  ReportStatus,
  SessionStatus,
  UrgencyLevel,
} from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportStatusBadge, UrgencyBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

interface CounselorDashboardPayload {
  counselor: { teacherId: string; isOnDuty: boolean };
  stats: {
    submittedCount: number;
    activeCriticalCount: number;
    inProgressCount: number;
    unreadStudentMessages: number;
    upcomingSessionsCount: number;
  };
  criticalCases: Array<{
    id: string;
    reportNumber: string;
    status: ReportStatus;
    urgency: UrgencyLevel;
    isAnonymous: boolean;
    categoryName: string;
    title: string;
    createdAt: string;
  }>;
  upcomingSessions: Array<{
    id: string;
    mode: CounselingMode;
    status: SessionStatus;
    scheduledStartAt: string;
    studentName: string;
    studentNisn: string;
  }>;
}

export function CounselorDashboard() {
  const [data, setData] = useState<CounselorDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<CounselorDashboardPayload>("/api/counselor/dashboard")
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat dashboard Guru BK.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  // Realtime listener for new incoming reports / critical alerts.
  useEffect(() => {
    let channel: ReturnType<
      ReturnType<typeof createSupabaseBrowserClient>["channel"]
    > | null = null;
    try {
      const supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel("counselor-dashboard-alerts")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "reports" },
          () => {
            setReloadTick((t) => t + 1);
          },
        )
        .subscribe();
    } catch {
      // Safe fallback when client env is unavailable in static tests.
    }
    return () => {
      if (channel) void channel.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Dashboard tidak dapat dimuat."}
        onRetry={() => {
          setLoading(true);
          setError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
            Dashboard Triase Guru BK
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Pantau laporan masuk, kasus darurat kritis, pesan siswa, dan jadwal
            konseling hari ini.
          </p>
        </div>
        <Badge variant={data.counselor.isOnDuty ? "success" : "neutral"}>
          {data.counselor.isOnDuty ? "Piket Aktif" : "Standby"}
        </Badge>
      </div>

      {data.stats.activeCriticalCount > 0 ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            <div>
              <p className="text-sm font-bold text-[#991B1B]">
                {data.stats.activeCriticalCount} Laporan Kritis / Darurat Aktif
              </p>
              <p className="text-xs text-[#7F1D1D]">
                Target SLA respons awal kasus kritis adalah maksimal 15 menit.
              </p>
            </div>
          </div>
          <Button asChild variant="destructive" size="sm">
            <Link href="/counselor/reports?urgency=critical">
              Tangani Kasus Kritis
            </Link>
          </Button>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ClipboardList className="h-4 w-4 text-[#2563EB]" />
              <span>Laporan Baru (Submitted)</span>
            </CardDescription>
            <CardTitle className="text-2xl">{data.stats.submittedCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
              <span>Kritis Aktif</span>
            </CardDescription>
            <CardTitle className="text-2xl text-[#DC2626]">
              {data.stats.activeCriticalCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-[#D97706]" />
              <span>Pesan Belum Dibaca</span>
            </CardDescription>
            <CardTitle className="text-2xl">
              {data.stats.unreadStudentMessages}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <CalendarHeart className="h-4 w-4 text-[#16A36A]" />
              <span>Sesi Konseling Mendatang</span>
            </CardDescription>
            <CardTitle className="text-2xl">
              {data.stats.upcomingSessionsCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Antrean Prioritas Kritis
              </CardTitle>
              <CardDescription>
                Kasus darurat yang membutuhkan perhatian segera.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/counselor/reports">Semua Laporan</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.criticalCases.length === 0 ? (
              <EmptyState
                title="Tidak ada kasus kritis aktif"
                description="Semua laporan darurat telah tertangani atau belum ada laporan kritis baru."
              />
            ) : (
              <ul className="space-y-3">
                {data.criticalCases.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/counselor/reports/${item.id}`}
                      className="block rounded-xl border border-[#FECACA] bg-[#FEF2F2]/40 p-3.5 transition-colors hover:bg-[#FEF2F2]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold">
                          {item.reportNumber}
                        </span>
                        <div className="flex gap-1.5">
                          <UrgencyBadge urgency={item.urgency} />
                          <ReportStatusBadge status={item.status} />
                        </div>
                      </div>
                      <p className="mt-1 font-semibold text-[#142B4A]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        {item.categoryName} •{" "}
                        {item.isAnonymous ? "Pelapor Anonim" : "Teridentifikasi"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Jadwal Konseling Anda
              </CardTitle>
              <CardDescription>
                Permintaan &amp; sesi terjadwal yang ditugaskan kepada Anda.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="secondary">
              <Link href="/counselor/counseling">Kelola Konseling</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.upcomingSessions.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title="Belum ada sesi terjadwal"
                description="Jadwal sesi konseling mendatang akan muncul di sini."
              />
            ) : (
              <ul className="space-y-3">
                {data.upcomingSessions.map((ses) => (
                  <li
                    key={ses.id}
                    className="rounded-xl border border-[#E2E8F0] p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#142B4A]">
                        {ses.studentName}
                      </span>
                      <Badge variant="blue">{ses.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#475569]">
                      {new Date(ses.scheduledStartAt).toLocaleString("id-ID")} •{" "}
                      {ses.mode === "online" ? "Daring" : "Tatap Muka"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
