"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileUp,
  MessageSquareLock,
  Send,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ReportStatus, UrgencyLevel } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { ErrorState } from "@/components/shared/error-state";

interface StudentReportDetailData {
  id: string;
  reportNumber: string;
  categoryName: string;
  status: ReportStatus;
  urgency: UrgencyLevel;
  isEmergency: boolean;
  title: string;
  chronology: string;
  location: string;
  resolutionSummary: string | null;
  incidentAt: string;
  createdAt: string;
  parties: Array<{
    id: string;
    partyRole: string;
    name: string;
    classOrRelation: string | null;
  }>;
  attachments: Array<{
    id: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    scanStatus: string;
    createdAt: string;
  }>;
  timeline: Array<{
    id: string;
    from_status: ReportStatus | null;
    to_status: ReportStatus;
    created_at: string;
  }>;
}

interface ChatMessageItem {
  id: string;
  senderType: string;
  body: string;
  createdAt: string;
}

export function StudentReportDetail({ reportId }: { reportId: string }) {
  const [report, setReport] = useState<StudentReportDetailData | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const lastCursorRef = useRef<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [messageBody, setMessageBody] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<StudentReportDetailData>(`/api/student/reports/${reportId}`),
      apiFetch<{ messages: ChatMessageItem[] }>(
        `/api/student/reports/${reportId}/messages`,
      ),
    ])
      .then(([repRes, msgRes]) => {
        if (!active) return;
        setReport(repRes.data);
        setMessages(msgRes.data.messages);
        const latest = msgRes.data.messages[msgRes.data.messages.length - 1];
        if (latest) lastCursorRef.current = latest.createdAt;
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat detail laporan.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId, reloadTick]);

  // Supabase Realtime trigger + 10s visibility-aware fallback cursor fetch.
  useEffect(() => {
    if (!report) return;

    let active = true;
    const syncMessages = () => {
      const cursor = lastCursorRef.current;
      const qs = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
      apiFetch<{ messages: ChatMessageItem[] }>(
        `/api/student/reports/${reportId}/messages${qs}`,
      )
        .then((res) => {
          if (!active || res.data.messages.length === 0) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const next = [...prev];
            for (const m of res.data.messages) {
              if (!seen.has(m.id)) next.push(m);
            }
            const latest = next[next.length - 1];
            if (latest) lastCursorRef.current = latest.createdAt;
            return next;
          });
        })
        .catch(() => {
          // Transient poll/realtime refresh errors retry automatically.
        });
    };

    let channel: ReturnType<
      ReturnType<typeof createSupabaseBrowserClient>["channel"]
    > | null = null;
    try {
      const supabase = createSupabaseBrowserClient();
      channel = supabase
        .channel(`student-case-${reportId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "case_messages",
            filter: `report_id=eq.${reportId}`,
          },
          () => {
            syncMessages();
          },
        )
        .subscribe();
    } catch {
      // Fallback polling still handles updates if Realtime is unavailable.
    }

    const fallbackInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncMessages();
      }
    }, 10000);

    return () => {
      active = false;
      clearInterval(fallbackInterval);
      if (channel) {
        void channel.unsubscribe();
      }
    };
  }, [report, reportId]);

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageBody.trim()) return;
    setChatError(null);
    setSending(true);
    try {
      const res = await apiFetch<ChatMessageItem>(
        `/api/student/reports/${reportId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ body: messageBody }),
        },
      );
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.data.id)) return prev;
        return [...prev, res.data];
      });
      lastCursorRef.current = res.data.createdAt;
      setMessageBody("");
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Gagal mengirim pesan.",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/student/reports/${reportId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        data?: StudentReportDetailData["attachments"][number];
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setUploadNotice(json.error?.message ?? "Gagal mengunggah bukti.");
      } else {
        setReport((prev) =>
          prev
            ? { ...prev, attachments: [...prev.attachments, json.data!] }
            : prev,
        );
        setUploadNotice("Bukti berhasil diunggah.");
      }
    } catch {
      setUploadNotice("Terjadi kendala saat mengunggah bukti.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <ErrorState
        message={error ?? "Laporan tidak ditemukan."}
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
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/student">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali</span>
          </Link>
        </Button>
        <span className="font-mono text-xs font-semibold text-[#475569]">
          {report.reportNumber}
        </span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <ReportStatusBadge status={report.status} />
            <UrgencyBadge urgency={report.urgency} />
            <Badge variant="neutral">{report.categoryName}</Badge>
          </div>
          <CardTitle className="mt-2">{report.title}</CardTitle>
          <CardDescription>
            {report.location} •{" "}
            {new Date(report.incidentAt).toLocaleString("id-ID")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-xl bg-[#F8FAFC] p-4 border border-[#E2E8F0]">
            <p className="mb-1 text-xs font-semibold text-[#475569]">
              Kronologi Kejadian
            </p>
            <p className="whitespace-pre-wrap leading-relaxed text-[#142B4A]">
              {report.chronology}
            </p>
          </div>

          {report.resolutionSummary ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4">
              <p className="mb-1 text-xs font-semibold text-[#15803D]">
                Ringkasan Penyelesaian
              </p>
              <p className="whitespace-pre-wrap text-[#142B4A]">
                {report.resolutionSummary}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquareLock className="h-4 w-4 text-[#2563EB]" />
              <span>Chat Rahasia dengan Guru BK</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Percakapan dienkripsi dan hanya dapat dilihat oleh kamu dan Guru BK.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              aria-live="polite"
              className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  Belum ada percakapan. Sampaikan pertanyaan atau informasi
                  tambahan di sini.
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderType === "student";
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${
                          isMine
                            ? "bg-[#2563EB] text-white"
                            : "border border-[#E2E8F0] bg-white text-[#142B4A]"
                        }`}
                      >
                        <p className="mb-1 text-[10px] font-semibold opacity-80">
                          {isMine ? "Kamu" : "Guru BK"}
                        </p>
                        <p className="whitespace-pre-wrap">{msg.body}</p>
                      </div>
                      <span className="mt-1 text-[10px] text-[#64748B]">
                        {new Date(msg.createdAt).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {chatError ? (
              <p className="text-xs text-[#DC2626]">{chatError}</p>
            ) : null}

            <form onSubmit={handleSendMessage} className="space-y-2">
              <Textarea
                rows={2}
                placeholder="Tulis pesan untuk Guru BK..."
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                required
              />
              <Button
                type="submit"
                disabled={sending || !messageBody.trim()}
                className="w-full"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sending ? "Mengirim..." : "Kirim Pesan"}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
                <span>Riwayat Penanganan</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3 border-l-2 border-[#E2E8F0] pl-4">
                {report.timeline.map((stepItem) => (
                  <li key={stepItem.id} className="space-y-0.5">
                    <ReportStatusBadge status={stepItem.to_status} />
                    <p className="text-xs text-[#64748B]">
                      {new Date(stepItem.created_at).toLocaleString("id-ID")}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileUp className="h-4 w-4 text-[#2563EB]" />
                <span>Bukti Terlampir ({report.attachments.length}/5)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {report.attachments.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Belum ada file bukti terlampir.
                </p>
              ) : (
                <ul className="space-y-2">
                  {report.attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium">
                        {att.originalFilename}
                      </span>
                      <Badge
                        variant={
                          att.scanStatus === "clean"
                            ? "success"
                            : att.scanStatus === "infected"
                              ? "critical"
                              : "neutral"
                        }
                      >
                        {att.scanStatus}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}

              {report.attachments.length < 5 ? (
                <div className="space-y-1.5 pt-2">
                  <Label htmlFor="stu-extra-file" className="text-xs">
                    Tambah Bukti Baru
                  </Label>
                  <Input
                    id="stu-extra-file"
                    type="file"
                    disabled={uploading}
                    accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/mp4,audio/wav"
                    onChange={handleUpload}
                  />
                  {uploadNotice ? (
                    <p className="text-xs text-[#475569]">{uploadNotice}</p>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
