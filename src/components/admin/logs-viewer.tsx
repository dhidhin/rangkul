"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, MessageSquareWarning, Search } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { AuditLogRow, NotificationLogRow } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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

export function LogsViewer() {
  const [tab, setTab] = useState<"audit" | "notifications">("audit");
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [notifLogs, setNotifLogs] = useState<NotificationLogRow[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const reloadLogs = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const request =
      tab === "audit"
        ? apiFetch<AuditLogRow[]>(
            `/api/admin/audit-logs?${new URLSearchParams({
              page: "1",
              limit: "50",
              action: actionFilter,
            })}`,
          ).then((res) => {
            if (!active) return;
            setAuditLogs(res.data);
          })
        : apiFetch<NotificationLogRow[]>(
            "/api/admin/notification-logs?page=1&limit=50",
          ).then((res) => {
            if (!active) return;
            setNotifLogs(res.data);
          });

    request
      .then(() => {
        if (!active) return;
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat log teknis.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, actionFilter, reloadTick]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">
          Audit Log Teknis &amp; Log Notifikasi
        </h1>
        <p className="text-sm text-[#475569]">
          Catatan historis append-only tanpa memuat isi laporan, identitas
          korban, atau token anonim.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === "audit" ? "default" : "outline"}
          onClick={() => setTab("audit")}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>Audit Log Teknis</span>
        </Button>
        <Button
          type="button"
          variant={tab === "notifications" ? "default" : "outline"}
          onClick={() => setTab("notifications")}
        >
          <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
          <span>Log Pengiriman WhatsApp</span>
        </Button>
      </div>

      {tab === "audit" ? (
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <Input
            placeholder="Filter aksi (mis. ADMIN_CLASS)..."
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="pl-9"
          />
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={reloadLogs} />
      ) : tab === "audit" ? (
        auditLogs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada audit log"
            description="Setiap perubahan konfigurasi dan master data akan tercatat otomatis di sini."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Waktu</TableHead>
                <TableHead>Aksi</TableHead>
                <TableHead>Resource</TableHead>
                <TableHead>Role Aktor</TableHead>
                <TableHead>Metadata</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {auditLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs text-[#475569]">
                    {new Date(log.created_at).toLocaleString("id-ID")}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold">
                    {log.action}
                  </TableCell>
                  <TableCell>{log.resource_type}</TableCell>
                  <TableCell>
                    <Badge variant="neutral">{log.actor_role ?? "system"}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[#475569]">
                    {JSON.stringify(log.metadata)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      ) : notifLogs.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title="Belum ada log pengiriman Wablas"
          description="Log pengiriman WhatsApp akan muncul setelah outbox memproses notifikasi."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Reference ID</TableHead>
              <TableHead>Percobaan</TableHead>
              <TableHead>HTTP</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notifLogs.map((log) => (
              <TableRow key={log.id}>
                <TableCell className="text-xs text-[#475569]">
                  {new Date(log.created_at).toLocaleString("id-ID")}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {log.reference_id}
                </TableCell>
                <TableCell>#{log.attempt_number}</TableCell>
                <TableCell>{log.http_status ?? "-"}</TableCell>
                <TableCell>
                  <Badge
                    variant={
                      log.status === "delivered" || log.status === "read"
                        ? "success"
                        : log.status === "failed" || log.status === "rejected"
                          ? "critical"
                          : "blue"
                    }
                  >
                    {log.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
