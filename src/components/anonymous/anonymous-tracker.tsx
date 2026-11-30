"use client";

import { useEffect, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  Lock,
  LogOut,
  MessageSquareLock,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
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

interface AnonymousReportDetail {
  id: string;
  reportNumber: string;
  categoryName: string;
  status: ReportStatus;
  urgency: UrgencyLevel;
  isEmergency: boolean;
  title: string;
  location: string;
  incidentAt: string;
  createdAt: string;
  timeline: Array<{
    id: string;
    from_status: ReportStatus | null;
    to_status: ReportStatus;
    created_at: string;
  }>;
  attachments: Array<{
    id: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    scanStatus: string;
    createdAt: string;
  }>;
}

interface ChatMessageItem {
  id: string;
  senderType: string;
  body: string;
  createdAt: string;
}

export function AnonymousTracker() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [report, setReport] = useState<AnonymousReportDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const lastCursorRef = useRef<string>("");

  const [mode, setMode] = useState<"login" | "recover">("login");
  const [reportNumber, setReportNumber] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [rotatedCreds, setRotatedCreds] = useState<{
    reportNumber: string;
    accessToken: string;
    recoveryCode: string;
  } | null>(null);

  const [maskNumber, setMaskNumber] = useState(true);
  const [messageBody, setMessageBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [sessionTick, setSessionTick] = useState(0);

  // Check active anonymous cookie session on mount or after login/recovery.
  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<AnonymousReportDetail>("/api/anonymous/report"),
      apiFetch<{ messages: ChatMessageItem[] }>("/api/anonymous/messages"),
    ])
      .then(([reportRes, msgRes]) => {
        if (!active) return;
        setReport(reportRes.data);
        setMessages(msgRes.data.messages);
        const latest = msgRes.data.messages[msgRes.data.messages.length - 1];
        if (latest) {
          lastCursorRef.current = latest.createdAt;
        }
        setCheckingSession(false);
      })
      .catch(() => {
        if (!active) return;
        setReport(null);
        setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [sessionTick]);

  // Visibility-aware cursor smart polling (4s when visible, paused when tab hidden).
  useEffect(() => {
    if (!report) return;

    let active = true;
    const poll = () => {
      if (document.visibilityState !== "visible") return;
      const cursor = lastCursorRef.current;
      const qs = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
      apiFetch<{ messages: ChatMessageItem[] }>(`/api/anonymous/messages${qs}`)
        .then((res) => {
          if (!active || res.data.messages.length === 0) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const next = [...prev];
            for (const m of res.data.messages) {
              if (!seen.has(m.id)) {
                next.push(m);
              }
            }
            const last = next[next.length - 1];
            if (last) lastCursorRef.current = last.createdAt;
            return next;
          });
        })
        .catch(() => {
          // Silent transient poll retry on next tick.
        });
    };

    const interval = setInterval(poll, 4000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [report]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      await apiFetch("/api/anonymous/session", {
        method: "POST",
        body: JSON.stringify({
          report_number: reportNumber,
          access_token: accessToken,
        }),
      });
      setAccessToken("");
      setCheckingSession(true);
      setSessionTick((t) => t + 1);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Gagal membuka sesi.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await apiFetch<{
        reportNumber: string;
        accessToken: string;
        recoveryCode: string;
      }>("/api/anonymous/recover", {
        method: "POST",
        body: JSON.stringify({
          report_number: reportNumber,
          recovery_code: recoveryCode,
        }),
      });
      setRotatedCreds(res.data);
      setRecoveryCode("");
      setCheckingSession(true);
      setSessionTick((t) => t + 1);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Gagal memulihkan akses.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageBody.trim()) return;
    setChatError(null);
    setSendingMsg(true);
    try {
      const res = await apiFetch<ChatMessageItem>("/api/anonymous/messages", {
        method: "POST",
        body: JSON.stringify({ body: messageBody }),
      });
      setMessages((prev) => [...prev, res.data]);
      lastCursorRef.current = res.data.createdAt;
      setMessageBody("");
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Gagal mengirim pesan.",
      );
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleAdditionalUpload(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const response = await fetch("/api/anonymous/attachments", {
        method: "POST",
        body: fd,
      });
      const json = (await response.json()) as {
        data?: AnonymousReportDetail["attachments"][number];
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        setUploadNotice(json.error?.message ?? "Gagal mengunggah bukti.");
      } else {
        setReport((prev) =>
          prev
            ? { ...prev, attachments: [...prev.attachments, json.data!] }
            : prev,
        );
        setUploadNotice("Bukti berhasil diunggah dan masuk antrean pemindaian.");
      }
    } catch {
      setUploadNotice("Terjadi kesalahan saat mengunggah bukti.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleCloseSession() {
    await fetch("/api/anonymous/session", { method: "DELETE" });
    setReport(null);
    setMessages([]);
    lastCursorRef.current = "";
  }

  if (checkingSession) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!report) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <div className="flex gap-2 pb-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "login" ? "default" : "outline"}
              onClick={() => {
                setMode("login");
                setAuthError(null);
              }}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Masuk dengan Token</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "recover" ? "default" : "outline"}
              onClick={() => {
                setMode("recover");
                setAuthError(null);
              }}
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Lupa Token (Kode Pemulihan)</span>
            </Button>
          </div>
          <CardTitle>
            {mode === "login"
              ? "Lacak Laporan & Chat Anonim"
              : "Pulihkan Token Akses Anonim"}
          </CardTitle>
          <CardDescription>
            {mode === "login"
              ? "Masukkan nomor laporan dan token akses yang Anda simpan saat melapor."
              : "Masukkan nomor laporan dan kode pemulihan untuk menerbitkan pasangan token baru."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={mode === "login" ? handleLogin : handleRecover}
            className="space-y-4"
          >
            {authError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
              >
                {authError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="track-num">Nomor Laporan</Label>
              <Input
                id="track-num"
                placeholder="RNK-202611-A7K9M2"
                value={reportNumber}
                onChange={(e) => setReportNumber(e.target.value.toUpperCase())}
                required
              />
            </div>

            {mode === "login" ? (
              <div className="space-y-1.5">
                <Label htmlFor="track-token">Token Akses</Label>
                <Input
                  id="track-token"
                  type="password"
                  placeholder="Tempel token akses Anda"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="track-recovery">Kode Pemulihan</Label>
                <Input
                  id="track-recovery"
                  placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  required
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={authSubmitting}>
              {authSubmitting
                ? "Memverifikasi..."
                : mode === "login"
                  ? "Buka Status & Chat"
                  : "Terbitkan Token Baru"}
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {rotatedCreds ? (
        <Card className="border-[#FDE68A] bg-[#FFFBEB]">
          <CardHeader>
            <CardTitle className="text-base">
              Token Baru Diterbitkan (Simpan Sekarang)
            </CardTitle>
            <CardDescription>
              Token lama Anda telah dinonaktifkan. Simpan token dan kode
              pemulihan terbaru berikut:
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 font-mono text-xs">
            <p>
              <strong>Token Baru:</strong> {rotatedCreds.accessToken}
            </p>
            <p>
              <strong>Kode Pemulihan Baru:</strong> {rotatedCreds.recoveryCode}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <ReportStatusBadge status={report.status} />
              <UrgencyBadge urgency={report.urgency} />
              <Badge variant="neutral">{report.categoryName}</Badge>
            </div>
            <CardTitle>{report.title}</CardTitle>
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <span className="font-mono">
                {maskNumber ? "RNK-••••••-••••••" : report.reportNumber}
              </span>
              <button
                type="button"
                onClick={() => setMaskNumber((m) => !m)}
                className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
              >
                {maskNumber ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Tampilkan</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Sembunyikan</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCloseSession}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Tutup Sesi Anonim</span>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 border-t border-[#E2E8F0] pt-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Lokasi Kejadian</p>
            <p className="mt-0.5">{report.location}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B]">Waktu Kejadian</p>
            <p className="mt-0.5">
              {new Date(report.incidentAt).toLocaleString("id-ID")}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquareLock className="h-4 w-4 text-[#2563EB]" />
              <span>Chat Rahasia dengan Guru BK</span>
            </CardTitle>
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <RefreshCw className="h-3 w-3" />
              <span>Pembaruan pesan otomatis aktif saat tab dibuka.</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              aria-live="polite"
              className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
            >
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  Belum ada pesan. Kamu dapat mengirim informasi tambahan kepada
                  Guru BK di sini secara aman.
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderType === "anonymous_reporter";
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
                          {isMine ? "Kamu (Anonim)" : "Guru BK"}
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
                disabled={sendingMsg || !messageBody.trim()}
                className="w-full"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sendingMsg ? "Mengirim..." : "Kirim Pesan Aman"}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
                <span>Riwayat Status Kasus</span>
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
                <span>Lampiran Bukti ({report.attachments.length}/5)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {report.attachments.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Belum ada bukti terlampir.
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
                  <Label htmlFor="extra-evidence" className="text-xs">
                    Tambah Bukti Tambahan
                  </Label>
                  <Input
                    id="extra-evidence"
                    type="file"
                    disabled={uploading}
                    accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/mp4,audio/wav"
                    onChange={handleAdditionalUpload}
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
