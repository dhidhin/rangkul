"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarHeart,
  FilePlus2,
  Lock,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type {
  CounselingMode,
  ReportStatus,
  SessionStatus,
  UrgencyLevel,
} from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

interface DashboardPayload {
  student: {
    id: string;
    nisn: string;
    classId: string;
    className: string | null;
  } | null;
  stats: {
    totalReports: number;
    unreadMessages: number;
    upcomingSessionsCount: number;
  };
  recentReports: Array<{
    id: string;
    reportNumber: string;
    categoryName: string;
    status: ReportStatus;
    urgency: UrgencyLevel;
    isEmergency: boolean;
    title: string;
    createdAt: string;
  }>;
  upcomingSessions: Array<{
    id: string;
    mode: CounselingMode;
    status: SessionStatus;
    scheduledStartAt: string;
    scheduledEndAt: string;
    locationOrLink: string;
  }>;
}

export function StudentDashboard() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardPayload>("/api/student/dashboard")
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat dashboard siswa.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-4 sm:grid-cols-3">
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
        message={error ?? "Data dashboard belum tersedia."}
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
      <section className="rounded-2xl border border-[#BFDBFE] bg-[#EAF2FF] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge variant="blue" className="mb-2 bg-white">
              {data.student?.className ?? "Siswa Rangkul"}
            </Badge>
            <h1 className="text-xl font-bold text-[#142B4A] sm:text-2xl">
              Kamu aman di sini. Apa yang bisa kami bantu hari ini?
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              Laporan teridentifikasi hanya terlihat oleh kamu dan Guru BK. Jika
              ingin melapor tanpa nama, kamu tetap bisa memakai jalur anonim.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:shrink-0">
            <Button asChild>
              <Link href="/student/reports/new">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Buat Pengaduan</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/lapor">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Atau Lapor Anonim</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {!data.student ? (
        <div className="flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Akun Belum Tertaut Data Induk Siswa</p>
            <p className="text-xs">
              Hubungi Admin sekolah untuk menautkan akun ke NISN &amp; kelasmu
              sebelum membuat laporan teridentifikasi atau menjadwalkan konseling.
            </p>
          </div>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Laporan Saya</CardDescription>
            <CardTitle className="text-2xl">{data.stats.totalReports}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-[#2563EB]" />
              <span>Pesan Baru Guru BK</span>
            </CardDescription>
            <CardTitle className="text-2xl">
              {data.stats.unreadMessages}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <CalendarHeart className="h-4 w-4 text-[#16A36A]" />
              <span>Konseling Mendatang</span>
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
              <CardTitle className="text-base">Pengaduan Terbaru</CardTitle>
              <CardDescription>
                Klik laporan untuk memantau progres atau chat dengan Guru BK.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.recentReports.length === 0 ? (
              <EmptyState
                title="Belum ada pengaduan"
                description="Kamu belum memiliki pengaduan teridentifikasi. Kamu bisa membuat laporan kapan pun dibutuhkan."
                action={
                  <Button asChild size="sm">
                    <Link href="/student/reports/new">Buat Laporan</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {data.recentReports.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/student/reports/${item.id}`}
                      className="block rounded-xl border border-[#E2E8F0] p-3.5 transition-colors hover:bg-[#F8FAFC]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#475569]">
                          {item.reportNumber}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <ReportStatusBadge status={item.status} />
                          <UrgencyBadge urgency={item.urgency} />
                        </div>
                      </div>
                      <p className="mt-1.5 font-semibold text-[#142B4A]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {item.categoryName} •{" "}
                        {new Date(item.createdAt).toLocaleDateString("id-ID")}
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
              <CardTitle className="text-base">Jadwal Konseling</CardTitle>
              <CardDescription>
                Sesi tatap muka maupun daring bersama Guru BK.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="secondary">
              <Link href="/student/counseling">Kelola</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.upcomingSessions.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title="Belum ada jadwal konseling"
                description="Butuh teman bicara atau bimbingan pribadi? Ajukan jadwal konseling dengan Guru BK."
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link href="/student/counseling">Ajukan Konseling</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {data.upcomingSessions.map((ses) => (
                  <li
                    key={ses.id}
                    className="rounded-xl border border-[#E2E8F0] p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="blue">
                        {ses.mode === "online" ? "Daring" : "Tatap Muka"}
                      </Badge>
                      <Badge variant="neutral">{ses.status}</Badge>
                    </div>
                    <p className="mt-1.5 font-medium text-[#142B4A]">
                      {new Date(ses.scheduledStartAt).toLocaleString("id-ID")}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      {ses.locationOrLink}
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
