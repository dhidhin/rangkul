"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarHeart, CheckCircle2, Lock, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import {
  URGENCY_LEVELS,
  type CounselingMode,
  type SessionStatus,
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
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

interface CounselorSessionItem {
  id: string;
  studentName: string;
  studentNisn: string;
  studentClass: string;
  counselorName: string;
  isOwner: boolean;
  mode: CounselingMode;
  status: SessionStatus;
  scheduledStartAt: string;
  scheduledEndAt: string;
  locationOrLink: string;
  topic: string | null;
}

interface StudentOption {
  id: string;
  nisn: string;
  fullName: string;
  className: string;
}

function defaultSlot(): { start: string; end: string } {
  const start = new Date(Date.now() + 2 * 3600_000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 45 * 60_000);
  const toLocal = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  return { start: toLocal(start), end: toLocal(end) };
}

export function CounselorCounselingWorkspace() {
  const [sessions, setSessions] = useState<CounselorSessionItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const slot = defaultSlot();
  const [studentId, setStudentId] = useState("");
  const [mode, setMode] = useState<CounselingMode>("in_person");
  const [startAt, setStartAt] = useState(slot.start);
  const [endAt, setEndAt] = useState(slot.end);
  const [locationOrLink, setLocationOrLink] = useState("Ruang Konseling BK 1");
  const [topic, setTopic] = useState("");
  const [creating, setCreating] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );
  const [assessment, setAssessment] = useState("");
  const [summary, setSummary] = useState("");
  const [followUpPlan, setFollowUpPlan] = useState("");
  const [riskLevel, setRiskLevel] = useState<UrgencyLevel>("low");
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordMsg, setRecordMsg] = useState<string | null>(null);

  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{
      sessions: CounselorSessionItem[];
      students: StudentOption[];
    }>("/api/counselor/counseling-sessions")
      .then((res) => {
        if (!active) return;
        setSessions(res.data.sessions);
        setStudents(res.data.students);
        setStudentId((prev) => prev || res.data.students[0]?.id || "");
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat jadwal konseling.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setFormMsg(null);
    try {
      await apiFetch("/api/counselor/counseling-sessions", {
        method: "POST",
        body: JSON.stringify({
          student_id: studentId,
          mode,
          scheduled_start_at: new Date(startAt).toISOString(),
          scheduled_end_at: new Date(endAt).toISOString(),
          location_or_link: locationOrLink,
          topic: topic.trim() || null,
        }),
      });
      setTopic("");
      setFormMsg("Jadwal konseling berhasil dibuat.");
      triggerReload();
    } catch (err) {
      setFormMsg(
        err instanceof Error ? err.message : "Gagal membuat jadwal konseling.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleSessionStatus(
    sessionId: string,
    status: SessionStatus,
  ) {
    await apiFetch(`/api/counselor/counseling-sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    triggerReload();
  }

  async function handleOpenPrivateRecord(sessionId: string) {
    setSelectedSessionId(sessionId);
    setRecordLoading(true);
    setRecordMsg(null);
    try {
      const res = await apiFetch<{
        assessment: string;
        summary: string;
        followUpPlan: string | null;
        riskLevel: UrgencyLevel;
      } | null>(`/api/counselor/counseling-records/${sessionId}`);

      if (res.data) {
        setAssessment(res.data.assessment);
        setSummary(res.data.summary);
        setFollowUpPlan(res.data.followUpPlan ?? "");
        setRiskLevel(res.data.riskLevel);
      } else {
        setAssessment("");
        setSummary("");
        setFollowUpPlan("");
        setRiskLevel("low");
      }
    } catch (err) {
      setRecordMsg(
        err instanceof Error
          ? err.message
          : "Gagal membuka rekam konseling privat.",
      );
    } finally {
      setRecordLoading(false);
    }
  }

  async function handleSavePrivateRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSessionId) return;
    setRecordMsg(null);
    try {
      await apiFetch(
        `/api/counselor/counseling-records/${selectedSessionId}`,
        {
          method: "PUT",
          body: JSON.stringify({
            assessment,
            summary,
            follow_up_plan: followUpPlan.trim() || null,
            risk_level: riskLevel,
          }),
        },
      );
      setRecordMsg("Rekam konseling privat tersimpan terenkripsi.");
    } catch (err) {
      setRecordMsg(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan rekam konseling privat.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
          Jadwal &amp; Rekam Konseling Privat
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Kelola sesi konseling siswa dan dokumentasikan rekam konseling privat
          (hanya dapat dibuka oleh konselor pemilik sesi).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Buat Jadwal Sesi Konseling</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreateSession}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="csl-stu">Siswa</Label>
              <Select
                id="csl-stu"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
              >
                <option value="">Pilih siswa</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {s.className}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csl-mode">Metode</Label>
              <Select
                id="csl-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as CounselingMode)}
              >
                <option value="in_person">Tatap Muka</option>
                <option value="online">Daring</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csl-loc">Ruang / Tautan</Label>
              <Input
                id="csl-loc"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csl-start">Mulai</Label>
              <Input
                id="csl-start"
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csl-end">Selesai</Label>
              <Input
                id="csl-end"
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csl-topic">Topik (Opsional)</Label>
              <Input
                id="csl-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-3">
              <span className="text-xs text-[#475569]">{formMsg ?? ""}</span>
              <Button type="submit" disabled={creating || !studentId}>
                <Plus className="h-4 w-4" />
                <span>{creating ? "Menyimpan..." : "Jadwalkan Sesi"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daftar Sesi Konseling</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : error ? (
              <ErrorState
                message={error}
                onRetry={() => {
                  setLoading(true);
                  triggerReload();
                }}
              />
            ) : sessions.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title="Belum ada sesi konseling"
                description="Jadwal sesi konseling akan tampil di sini."
              />
            ) : (
              <ul className="space-y-3">
                {sessions.map((ses) => (
                  <li
                    key={ses.id}
                    className="rounded-xl border border-[#E2E8F0] p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#142B4A]">
                          {ses.studentName} ({ses.studentClass})
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Konselor: {ses.counselorName}
                        </p>
                      </div>
                      <Badge variant="blue">{ses.status}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-[#475569]">
                      {new Date(ses.scheduledStartAt).toLocaleString("id-ID")} •{" "}
                      {ses.locationOrLink}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {ses.status === "requested" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleSessionStatus(ses.id, "scheduled")}
                        >
                          Konfirmasi Jadwal
                        </Button>
                      ) : null}
                      {ses.status === "scheduled" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleSessionStatus(ses.id, "completed")}
                        >
                          Tandai Selesai
                        </Button>
                      ) : null}
                      {ses.isOwner ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="navy"
                          onClick={() => handleOpenPrivateRecord(ses.id)}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>Rekam Konseling Privat</span>
                        </Button>
                      ) : (
                        <Badge variant="neutral">
                          Rekam privat terkunci (milik konselor lain)
                        </Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#BFDBFE]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-[#2563EB]" />
              <span>Rekam Konseling Privat</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Terisolasi ketat per Guru BK pemilik sesi (dienkripsi AES-256-GCM).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedSessionId ? (
              <p className="py-8 text-center text-xs text-[#64748B]">
                Pilih tombol &ldquo;Rekam Konseling Privat&rdquo; pada sesi milik
                Anda untuk menulis atau membaca catatan konseling.
              </p>
            ) : recordLoading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <form onSubmit={handleSavePrivateRecord} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-risk">Tingkat Risiko</Label>
                  <Select
                    id="rec-risk"
                    value={riskLevel}
                    onChange={(e) =>
                      setRiskLevel(e.target.value as UrgencyLevel)
                    }
                  >
                    {URGENCY_LEVELS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-assess">Asesmen Psikososial</Label>
                  <Textarea
                    id="rec-assess"
                    rows={3}
                    value={assessment}
                    onChange={(e) => setAssessment(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-sum">Ringkasan Sesi</Label>
                  <Textarea
                    id="rec-sum"
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-plan">Rencana Tindak Lanjut</Label>
                  <Textarea
                    id="rec-plan"
                    rows={2}
                    value={followUpPlan}
                    onChange={(e) => setFollowUpPlan(e.target.value)}
                  />
                </div>
                {recordMsg ? (
                  <p className="flex items-center gap-1.5 text-xs text-[#16A36A]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{recordMsg}</span>
                  </p>
                ) : null}
                <Button type="submit" className="w-full">
                  Simpan Rekam Privat
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
