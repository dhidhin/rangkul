"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarHeart, CheckCircle2, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { CounselingMode, SessionStatus } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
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
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

interface CounselingSessionItem {
  id: string;
  counselorName: string;
  mode: CounselingMode;
  status: SessionStatus;
  scheduledStartAt: string;
  scheduledEndAt: string;
  locationOrLink: string;
  topic: string | null;
}

interface CounselorOption {
  id: string;
  fullName: string;
  specialization: string | null;
}

function defaultTomorrowSlot(): { start: string; end: string } {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const toLocal = (d: Date) => {
    const copy = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
    return copy.toISOString().slice(0, 16);
  };
  return { start: toLocal(start), end: toLocal(end) };
}

export function StudentCounselingView() {
  const [sessions, setSessions] = useState<CounselingSessionItem[]>([]);
  const [counselors, setCounselors] = useState<CounselorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const initialSlots = defaultTomorrowSlot();
  const [counselorId, setCounselorId] = useState("");
  const [mode, setMode] = useState<CounselingMode>("in_person");
  const [startAt, setStartAt] = useState(initialSlots.start);
  const [endAt, setEndAt] = useState(initialSlots.end);
  const [topic, setTopic] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{
      sessions: CounselingSessionItem[];
      counselors: CounselorOption[];
    }>("/api/student/counseling-sessions")
      .then((res) => {
        if (!active) return;
        setSessions(res.data.sessions);
        setCounselors(res.data.counselors);
        setCounselorId((prev) => prev || res.data.counselors[0]?.id || "");
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat jadwal konseling.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch("/api/student/counseling-sessions", {
        method: "POST",
        body: JSON.stringify({
          counselor_teacher_id: counselorId,
          mode,
          scheduled_start_at: new Date(startAt).toISOString(),
          scheduled_end_at: new Date(endAt).toISOString(),
          topic: topic.trim() || null,
          consent_granted: consent,
        }),
      });
      setTopic("");
      setConsent(false);
      setSuccessMsg(
        "Permintaan konseling terkirim. Guru BK akan mengonfirmasi jadwalmu.",
      );
      triggerReload();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Gagal mengajukan sesi konseling.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
          Layanan Konseling Siswa
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Ajukan sesi bimbingan atau pendampingan bersama Guru BK secara tatap
          muka maupun daring.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ajukan Jadwal Konseling</CardTitle>
          <CardDescription>
            Catatan sesi konseling bersifat privat dan dijaga kerahasiaannya
            oleh Guru BK.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRequest} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="csl-teacher">Pilih Guru BK</Label>
                <Select
                  id="csl-teacher"
                  value={counselorId}
                  onChange={(e) => setCounselorId(e.target.value)}
                  required
                >
                  <option value="">Pilih Guru BK</option>
                  {counselors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                      {c.specialization ? ` — ${c.specialization}` : ""}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="csl-mode">Metode Pertemuan</Label>
                <Select
                  id="csl-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as CounselingMode)}
                >
                  <option value="in_person">Tatap Muka (Ruang BK)</option>
                  <option value="online">Daring (Online)</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="csl-start">Usulan Waktu Mulai</Label>
                <Input
                  id="csl-start"
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="csl-end">Usulan Waktu Selesai</Label>
                <Input
                  id="csl-end"
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="csl-topic">
                Hal yang Ingin Dibahas (Opsional)
              </Label>
              <Textarea
                id="csl-topic"
                rows={2}
                placeholder="Boleh dikosongkan jika ingin bercerita langsung saat sesi."
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#142B4A]">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Saya menyetujui layanan pendampingan konseling rahasia bersama
                Guru BK sekolah.
              </span>
            </label>

            {formError ? (
              <p className="text-xs text-[#DC2626]">{formError}</p>
            ) : null}
            {successMsg ? (
              <p className="flex items-center gap-1.5 text-xs text-[#16A36A]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{successMsg}</span>
              </p>
            ) : null}

            <Button
              type="submit"
              disabled={!consent || !counselorId || submitting}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting ? "Mengirim Pengajuan..." : "Ajukan Sesi Konseling"}
              </span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={triggerReload} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={CalendarHeart}
          title="Belum ada jadwal konseling"
          description="Sesi yang kamu ajukan atau jadwalkan bersama Guru BK akan tampil di sini."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sessions.map((ses) => (
            <Card key={ses.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="blue">
                    {ses.mode === "online" ? "Daring" : "Tatap Muka"}
                  </Badge>
                  <Badge
                    variant={
                      ses.status === "completed"
                        ? "success"
                        : ses.status === "cancelled"
                          ? "critical"
                          : "neutral"
                    }
                  >
                    {ses.status}
                  </Badge>
                </div>
                <CardTitle className="pt-1 text-base">
                  {ses.counselorName}
                </CardTitle>
                <CardDescription>
                  {new Date(ses.scheduledStartAt).toLocaleString("id-ID")} —{" "}
                  {new Date(ses.scheduledEndAt).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-[#475569]">
                <p>
                  <strong>Lokasi / Tautan:</strong> {ses.locationOrLink}
                </p>
                {ses.topic ? (
                  <p>
                    <strong>Topik:</strong> {ses.topic}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
