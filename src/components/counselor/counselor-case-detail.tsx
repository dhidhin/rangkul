"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  ExternalLink,
  FileCheck2,
  Lock,
  MessageSquareLock,
  Send,
  ShieldAlert,
  StickyNote,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CASE_STATUS_TRANSITIONS } from "@/lib/workflows/case-state-machine";
import {
  URGENCY_LEVELS,
  type ReportStatus,
  type UrgencyLevel,
} from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportStatusBadge, UrgencyBadge } from "@/components/shared/status-badge";
import { ErrorState } from "@/components/shared/error-state";

interface CounselorReportDetail {
  id: string;
  reportNumber: string;
  categoryName: string;
  reportedClassName: string | null;
  isAnonymous: boolean;
  status: ReportStatus;
  urgency: UrgencyLevel;
  isEmergency: boolean;
  title: string;
  chronology: string;
  location: string;
  resolutionSummary: string | null;
  incidentAt: string;
  createdAt: string;
  reporter: {
    fullName: string;
    nisn: string;
    className: string | null;
    contact: string | null;
  } | null;
  anonymousAccess: {
    expiresAt: string;
    revokedAt: string | null;
  } | null;
  parties: Array<{
    id: string;
    partyRole: string;
    name: string;
    classOrRelation: string | null;
    notes: string | null;
  }>;
  attachments: Array<{
    id: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    scanStatus: string;
    createdAt: string;
  }>;
  assignments: Array<{
    id: string;
    counselorTeacherId: string;
    counselorName: string;
    isPrimary: boolean;
  }>;
  timeline: Array<{
    id: string;
    fromStatus: ReportStatus | null;
    toStatus: ReportStatus;
    fromUrgency: UrgencyLevel | null;
    toUrgency: UrgencyLevel | null;
    actorName: string;
    reason: string | null;
    createdAt: string;
  }>;
  counselors: Array<{
    id: string;
    fullName: string;
    specialization: string | null;
  }>;
}

interface ChatMessageItem {
  id: string;
  senderType: string;
  body: string;
  createdAt: string;
}

interface CaseNoteItem {
  id: string;
  authorName: string;
  isOwnNote: boolean;
  content: string;
  createdAt: string;
}

export function CounselorCaseDetail({ reportId }: { reportId: string }) {
  const [detail, setDetail] = useState<CounselorReportDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [notes, setNotes] = useState<CaseNoteItem[]>([]);
  const lastCursorRef = useRef<string>("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [rightTab, setRightTab] = useState<"chat" | "notes" | "timeline">(
    "chat",
  );
  const [messageBody, setMessageBody] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState<ReportStatus>("reviewing");
  const [statusReason, setStatusReason] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [nextUrgency, setNextUrgency] = useState<UrgencyLevel>("medium");
  const [urgencyReason, setUrgencyReason] = useState("");
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [busy, setBusy] = useState(false);

  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<CounselorReportDetail>(`/api/counselor/reports/${reportId}`),
      apiFetch<{ messages: ChatMessageItem[] }>(
        `/api/counselor/reports/${reportId}/messages`,
      ),
      apiFetch<CaseNoteItem[]>(`/api/counselor/reports/${reportId}/notes`),
    ])
      .then(([detRes, msgRes, noteRes]) => {
        if (!active) return;
        setDetail(detRes.data);
        setMessages(msgRes.data.messages);
        setNotes(noteRes.data);
        const latest = msgRes.data.messages[msgRes.data.messages.length - 1];
        if (latest) lastCursorRef.current = latest.createdAt;

        const allowedNext = CASE_STATUS_TRANSITIONS[detRes.data.status];
        if (allowedNext[0]) setNextStatus(allowedNext[0]);
        setNextUrgency(detRes.data.urgency);
        setAssignTeacherId(
          (prev) => prev || detRes.data.counselors[0]?.id || "",
        );
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat detail kasus.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportId, reloadTick]);

  // Realtime chat sync for counselor workspace.
  useEffect(() => {
    if (!detail) return;
    let active = true;

    const syncChat = () => {
      const cursor = lastCursorRef.current;
      const qs = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
      apiFetch<{ messages: ChatMessageItem[] }>(
        `/api/counselor/reports/${reportId}/messages${qs}`,
      )
        .then((res) => {
          if (!active || res.data.messages.length === 0) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const next = [...prev];
            for (const m of res.data.messages) {
              if (!seen.has(m.id)) next.push(m);
            }
            const last = next[next.length - 1];
            if (last) lastCursorRef.current = last.createdAt;
            return next;
          });
        })
        .catch(() => {
          // Transient poll errors retry on next interval.
        });
    };

    let channel: ReturnType<
      ReturnType<typeof createSupabaseBrowserClient>["channel"]
    > | null = null;
    try {
      const supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel(`counselor-case-${reportId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "case_messages",
            filter: `report_id=eq.${reportId}`,
          },
          () => syncChat(),
        )
        .subscribe();
    } catch {
      // Fallback polling covers environments without live Realtime socket.
    }

    const fallback = setInterval(() => {
      if (document.visibilityState === "visible") syncChat();
    }, 6000);

    return () => {
      active = false;
      clearInterval(fallback);
      if (channel) void channel.unsubscribe();
    };
  }, [detail, reportId]);

  async function runAction(fn: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await fn();
      setActionNotice(successMessage);
      triggerReload();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal memproses perubahan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusUpdate() {
    await runAction(async () => {
      await apiFetch(`/api/counselor/reports/${reportId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          to_status: nextStatus,
          reason: statusReason.trim() || null,
          resolution_summary: resolutionSummary.trim() || null,
        }),
      });
      setStatusReason("");
    }, "Status kasus berhasil diperbarui.");
  }

  async function handleUrgencyUpdate(e: React.FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      await apiFetch(`/api/counselor/reports/${reportId}/urgency`, {
        method: "PATCH",
        body: JSON.stringify({
          urgency: nextUrgency,
          reason: urgencyReason,
        }),
      });
      setUrgencyReason("");
    }, "Tingkat urgensi kasus berhasil diperbarui.");
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      await apiFetch(`/api/counselor/reports/${reportId}/assign`, {
        method: "POST",
        body: JSON.stringify({
          counselor_teacher_id: assignTeacherId,
          is_primary: true,
        }),
      });
    }, "Penanggung jawab kasus berhasil ditetapkan.");
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageBody.trim()) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await apiFetch<ChatMessageItem>(
        `/api/counselor/reports/${reportId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ body: messageBody }),
        },
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data],
      );
      lastCursorRef.current = res.data.createdAt;
      setMessageBody("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengirim balasan chat.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await apiFetch<CaseNoteItem>(
        `/api/counselor/reports/${reportId}/notes`,
        {
          method: "POST",
          body: JSON.stringify({ content: noteBody }),
        },
      );
      setNotes((prev) => [res.data, ...prev]);
      setNoteBody("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyimpan catatan internal.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenEvidence(attachmentId: string) {
    setActionError(null);
    try {
      const res = await apiFetch<{ signedUrl: string }>(
        `/api/counselor/attachments/${attachmentId}/signed-url`,
        { method: "POST" },
      );
      window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal membuka file bukti.",
      );
    }
  }

  async function handleRevokeAnonymousToken() {
    await runAction(async () => {
      await apiFetch(
        `/api/counselor/reports/${reportId}/revoke-anonymous-token`,
        {
          method: "POST",
          body: JSON.stringify({ reason: revokeReason }),
        },
      );
      setRevokeReason("");
    }, "Token pelacakan anonim berhasil dicabut.");
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <ErrorState
        message={error ?? "Detail kasus tidak ditemukan."}
        onRetry={() => {
          setLoading(true);
          setError(null);
          triggerReload();
        }}
      />
    );
  }

  const allowedTransitions = CASE_STATUS_TRANSITIONS[detail.status];
  const needsConfirmation =
    nextStatus === "rejected" || nextStatus === "closed";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/counselor/reports">
              <ArrowLeft className="h-4 w-4" />
              <span>Daftar Laporan</span>
            </Link>
          </Button>
          <span className="font-mono text-sm font-bold text-[#142B4A]">
            {detail.reportNumber}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={detail.isAnonymous ? "neutral" : "blue"}>
            {detail.isAnonymous ? "Pelapor Anonim" : "Pelapor Teridentifikasi"}
          </Badge>
          <ReportStatusBadge status={detail.status} />
          <UrgencyBadge urgency={detail.urgency} />
        </div>
      </div>

      {actionNotice ? (
        <div className="rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] p-3 text-sm text-[#15803D]">
          {actionNotice}
        </div>
      ) : null}
      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]"
        >
          {actionError}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        {/* LEFT COLUMN: Case Details, Workflow, Assignments, Evidence */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{detail.title}</CardTitle>
              <CardDescription>
                {detail.categoryName} • Lokasi: {detail.location} • Kejadian:{" "}
                {new Date(detail.incidentAt).toLocaleString("id-ID")}
                {detail.reportedClassName
                  ? ` • Kelas: ${detail.reportedClassName}`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {detail.reporter ? (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EAF2FF]/60 p-3.5 text-xs">
                  <p className="font-semibold text-[#142B4A]">
                    Identitas Pelapor: {detail.reporter.fullName} (NISN:{" "}
                    {detail.reporter.nisn})
                  </p>
                  <p className="mt-0.5 text-[#334155]">
                    Kelas: {detail.reporter.className ?? "-"} • Kontak:{" "}
                    {detail.reporter.contact ?? "-"}
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                  <span>
                    Pelapor anonim — identitas tidak disimpan.{" "}
                    {detail.anonymousAccess?.revokedAt
                      ? `Token dicabut pada ${new Date(detail.anonymousAccess.revokedAt).toLocaleDateString("id-ID")}.`
                      : detail.anonymousAccess
                        ? `Token aktif hingga ${new Date(detail.anonymousAccess.expiresAt).toLocaleDateString("id-ID")}.`
                        : ""}
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <p className="mb-1 text-xs font-semibold text-[#64748B]">
                  Kronologi Kejadian
                </p>
                <p className="whitespace-pre-wrap leading-relaxed text-[#142B4A]">
                  {detail.chronology}
                </p>
              </div>

              {detail.parties.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#64748B]">
                    Pihak Terkait
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {detail.parties.map((p) => (
                      <li
                        key={p.id}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs"
                      >
                        <Badge variant="neutral" className="mb-1">
                          {p.partyRole}
                        </Badge>
                        <p className="font-semibold text-[#142B4A]">{p.name}</p>
                        {p.classOrRelation ? (
                          <p className="text-[#475569]">{p.classOrRelation}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileCheck2 className="h-4 w-4 text-[#2563EB]" />
                <span>Pengelolaan Bukti (Signed URL 60 Detik Fail-Closed)</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Hanya file dengan status pemindaian <code>clean</code> yang
                dapat dibuka. Setiap akses dicatat di audit_logs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {detail.attachments.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Tidak ada lampiran bukti pada laporan ini.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detail.attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] p-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-[#142B4A]">
                          {att.originalFilename}
                        </p>
                        <p className="text-[#64748B]">
                          {att.mimeType} •{" "}
                          {Math.ceil(att.fileSizeBytes / 1024)} KB
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            att.scanStatus === "clean"
                              ? "success"
                              : att.scanStatus === "infected"
                                ? "critical"
                                : "warning"
                          }
                        >
                          {att.scanStatus}
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={att.scanStatus !== "clean"}
                          onClick={() => handleOpenEvidence(att.id)}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Buka (60 dtk)</span>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Verifikasi &amp; Status Kasus
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="next-status">Status Berikutnya</Label>
                  <Select
                    id="next-status"
                    value={nextStatus}
                    onChange={(e) =>
                      setNextStatus(e.target.value as ReportStatus)
                    }
                  >
                    {allowedTransitions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="status-reason">
                    Alasan / Catatan Transisi
                  </Label>
                  <Textarea
                    id="status-reason"
                    rows={2}
                    placeholder="Wajib diisi saat menolak, menutup, atau membuka ulang kasus..."
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                  />
                </div>
                {nextStatus === "resolved" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="res-summary">Ringkasan Penyelesaian</Label>
                    <Textarea
                      id="res-summary"
                      rows={2}
                      placeholder="Ringkasan penyelesaian untuk pelapor..."
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                    />
                  </div>
                ) : null}

                {needsConfirmation ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" className="w-full" disabled={busy}>
                        Perbarui Status ({nextStatus})
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Konfirmasi Perubahan Status ke {nextStatus}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          Perubahan status akan dicatat permanen pada riwayat
                          kasus beserta aktor yang melakukan perubahan.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={handleStatusUpdate}>
                          Konfirmasi
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Button
                    type="button"
                    className="w-full"
                    disabled={busy}
                    onClick={handleStatusUpdate}
                  >
                    Perbarui Status
                  </Button>
                )}
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldAlert className="h-4 w-4 text-[#D97706]" />
                    <span>Penilaian Urgensi</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleUrgencyUpdate} className="space-y-3">
                    <Select
                      value={nextUrgency}
                      onChange={(e) =>
                        setNextUrgency(e.target.value as UrgencyLevel)
                      }
                    >
                      {URGENCY_LEVELS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </Select>
                    <Input
                      placeholder="Alasan perubahan urgensi (min 5 huruf)"
                      value={urgencyReason}
                      onChange={(e) => setUrgencyReason(e.target.value)}
                      required
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      className="w-full"
                      disabled={busy || nextUrgency === detail.urgency}
                    >
                      Ubah Urgensi
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <UserCheck className="h-4 w-4 text-[#2563EB]" />
                    <span>Penugasan Guru BK</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAssign} className="space-y-3">
                    <Select
                      value={assignTeacherId}
                      onChange={(e) => setAssignTeacherId(e.target.value)}
                    >
                      {detail.counselors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName}
                        </option>
                      ))}
                    </Select>
                    <Button
                      type="submit"
                      variant="secondary"
                      className="w-full"
                      disabled={busy || !assignTeacherId}
                    >
                      Tugaskan Penanggung Jawab
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </div>

          {detail.isAnonymous && !detail.anonymousAccess?.revokedAt ? (
            <Card className="border-[#FECACA]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-[#991B1B]">
                  <Ban className="h-4 w-4" />
                  <span>Pencabutan Token Akses Anonim</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Gunakan jika pelapor melaporkan tokennya bocor atau diketahui
                  pihak lain.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row">
                <Input
                  placeholder="Alasan pencabutan token (min 5 huruf)"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                />
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={busy || revokeReason.trim().length < 5}
                    >
                      Cabut Token
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Cabut Token Anonim?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Sesi pelacakan saat ini akan dihentikan seketika.
                        Pelapor masih dapat memakai kode pemulihan jika perlu.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Batal</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleRevokeAnonymousToken}
                        className="bg-[#DC2626] hover:bg-[#B91C1C]"
                      >
                        Ya, Cabut Token
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* RIGHT COLUMN: Visually Separated Chat, Internal Notes, and Timeline */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={rightTab === "chat" ? "default" : "outline"}
                onClick={() => setRightTab("chat")}
              >
                <MessageSquareLock className="h-4 w-4" />
                <span>Chat Pelapor</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={rightTab === "notes" ? "navy" : "outline"}
                onClick={() => setRightTab("notes")}
              >
                <StickyNote className="h-4 w-4" />
                <span>Catatan Internal BK</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={rightTab === "timeline" ? "secondary" : "outline"}
                onClick={() => setRightTab("timeline")}
              >
                <span>Riwayat ({detail.timeline.length})</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {rightTab === "chat" ? (
              <>
                <div className="rounded-lg border border-[#BFDBFE] bg-[#EAF2FF] px-3 py-2 text-xs font-medium text-[#142B4A]">
                  Saluran Chat Pelapor — pesan yang dikirim di sini{" "}
                  <strong>dapat dibaca langsung oleh pelapor/siswa</strong>.
                </div>

                <div
                  aria-live="polite"
                  className="max-h-96 space-y-3 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  {messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      Belum ada pesan chat pada kasus ini.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isCounselor = m.senderType === "counselor";
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            isCounselor ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm ${
                              isCounselor
                                ? "bg-[#142B4A] text-white"
                                : "border border-[#E2E8F0] bg-white text-[#142B4A]"
                            }`}
                          >
                            <p className="mb-0.5 text-[10px] font-semibold opacity-75">
                              {isCounselor ? "Guru BK" : "Pelapor"}
                            </p>
                            <p className="whitespace-pre-wrap">{m.body}</p>
                          </div>
                          <span className="mt-1 text-[10px] text-[#64748B]">
                            {new Date(m.createdAt).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="space-y-2">
                  <Textarea
                    rows={2}
                    placeholder="Tulis balasan suportif untuk siswa/pelapor..."
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    required
                  />
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={busy || !messageBody.trim()}
                  >
                    <Send className="h-4 w-4" />
                    <span>Kirim ke Pelapor</span>
                  </Button>
                </form>
              </>
            ) : null}

            {rightTab === "notes" ? (
              <>
                <div className="flex items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#92400E]">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    Catatan Internal BK — <strong>TIDAK terlihat</strong> oleh
                    siswa, pelapor anonim, maupun Admin.
                  </span>
                </div>

                <form onSubmit={handleAddNote} className="space-y-2">
                  <Textarea
                    rows={3}
                    placeholder="Catat hasil verifikasi, wawancara saksi, atau rencana tindak lanjut internal..."
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    required
                  />
                  <Button
                    type="submit"
                    variant="navy"
                    className="w-full"
                    disabled={busy || noteBody.trim().length < 3}
                  >
                    Simpan Catatan Internal
                  </Button>
                </form>

                <div className="max-h-80 space-y-2.5 overflow-y-auto">
                  {notes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#64748B]">
                      Belum ada catatan penanganan internal.
                    </p>
                  ) : (
                    notes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/60 p-3 text-xs"
                      >
                        <div className="mb-1 flex justify-between text-[#92400E]">
                          <span className="font-semibold">{n.authorName}</span>
                          <span>
                            {new Date(n.createdAt).toLocaleString("id-ID")}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-[#142B4A]">
                          {n.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : null}

            {rightTab === "timeline" ? (
              <ol className="space-y-3 border-l-2 border-[#E2E8F0] pl-4 text-xs">
                {detail.timeline.map((t) => (
                  <li key={t.id} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ReportStatusBadge status={t.toStatus} />
                      {t.toUrgency ? <UrgencyBadge urgency={t.toUrgency} /> : null}
                    </div>
                    <p className="text-[#475569]">
                      Oleh <strong>{t.actorName}</strong> •{" "}
                      {new Date(t.createdAt).toLocaleString("id-ID")}
                    </p>
                    {t.reason ? (
                      <p className="rounded-md bg-[#F8FAFC] p-2 text-[#142B4A]">
                        {t.reason}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
