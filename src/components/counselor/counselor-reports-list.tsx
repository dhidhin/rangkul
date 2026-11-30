"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Search } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import {
  REPORT_STATUSES,
  URGENCY_LEVELS,
  type ReportStatus,
  type UrgencyLevel,
} from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { ReportStatusBadge, UrgencyBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

interface CounselorReportListItem {
  id: string;
  reportNumber: string;
  categoryName: string;
  isAnonymous: boolean;
  status: ReportStatus;
  urgency: UrgencyLevel;
  isEmergency: boolean;
  title: string;
  createdAt: string;
  primaryCounselorName: string | null;
}

export function CounselorReportsList() {
  const [items, setItems] = useState<CounselorReportListItem[]>([]);
  const [status, setStatus] = useState("");
  const [urgency, setUrgency] = useState("");
  const [isAnonymous, setIsAnonymous] = useState("");
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      page: "1",
      limit: "50",
      status,
      urgency,
      isAnonymous,
      assignedToMe: String(assignedToMe),
      search,
    });

    apiFetch<{ items: CounselorReportListItem[] }>(
      `/api/counselor/reports?${qs}`,
    )
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar laporan kasus.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [status, urgency, isAnonymous, assignedToMe, search, reloadTick]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
          Daftar Laporan Masuk
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Verifikasi, nilai urgensi, tugaskan kasus, dan tangani laporan siswa
          maupun anonim.
        </p>
      </div>

      <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <Input
            placeholder="Cari RNK-..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua Status</option>
          {REPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>

        <Select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
          <option value="">Semua Urgensi</option>
          {URGENCY_LEVELS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </Select>

        <Select
          value={isAnonymous}
          onChange={(e) => setIsAnonymous(e.target.value)}
        >
          <option value="">Semua Pelapor</option>
          <option value="true">Anonim</option>
          <option value="false">Teridentifikasi</option>
        </Select>

        <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#142B4A]">
          <input
            type="checkbox"
            checked={assignedToMe}
            onChange={(e) => setAssignedToMe(e.target.checked)}
          />
          <span>Kasus Saya</span>
        </label>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Tidak ada laporan yang cocok"
          description="Sesuaikan filter pencarian untuk melihat laporan lainnya."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomor &amp; Judul</TableHead>
              <TableHead>Pelapor</TableHead>
              <TableHead>Urgensi</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Penanggung Jawab</TableHead>
              <TableHead className="text-right">Detail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <p className="font-mono text-xs font-semibold text-[#475569]">
                    {item.reportNumber}
                  </p>
                  <p className="font-medium text-[#142B4A]">{item.title}</p>
                  <p className="text-xs text-[#64748B]">
                    {item.categoryName} •{" "}
                    {new Date(item.createdAt).toLocaleDateString("id-ID")}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge variant={item.isAnonymous ? "neutral" : "blue"}>
                    {item.isAnonymous ? "Anonim" : "Teridentifikasi"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <UrgencyBadge urgency={item.urgency} />
                </TableCell>
                <TableCell>
                  <ReportStatusBadge status={item.status} />
                </TableCell>
                <TableCell className="text-xs text-[#475569]">
                  {item.primaryCounselorName ?? "Belum ditugaskan"}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={`/counselor/reports/${item.id}`}
                    className="rounded-lg bg-[#EAF2FF] px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#DCE9FF]"
                  >
                    Buka Kasus
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
