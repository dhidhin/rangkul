"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  FileUp,
  Lock,
  PhoneCall,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { PartyRole, UrgencyLevel } from "@/types/domain";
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
import { UrgencyBadge } from "@/components/shared/status-badge";
import { ErrorState } from "@/components/shared/error-state";

interface MetadataPayload {
  categories: Array<{
    id: string;
    name: string;
    description: string;
    default_urgency: UrgencyLevel;
  }>;
  classes: Array<{
    id: string;
    name: string;
  }>;
  settings: {
    maxAttachmentsPerReport: number;
    maxAttachmentSizeMb: number;
    emergencyHotlines: {
      sapa129: string;
      polisi: string;
      school_bk_label: string;
    };
  };
}

interface PartyDraft {
  party_role: PartyRole;
  name: string;
  class_or_relation: string;
}

const PARTY_LABELS: Record<PartyRole, string> = {
  victim: "Korban",
  witness: "Saksi",
  perpetrator: "Terduga Pelaku",
  other: "Pihak Lain",
};

function defaultIncidentLocalDatetime(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export function IdentifiedReportForm() {
  const router = useRouter();
  const [metadata, setMetadata] = useState<MetadataPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [categoryId, setCategoryId] = useState("");
  const [reportedClassId, setReportedClassId] = useState("");
  const [isEmergency, setIsEmergency] = useState(false);
  const [title, setTitle] = useState("");
  const [chronology, setChronology] = useState("");
  const [location, setLocation] = useState("");
  const [incidentAt, setIncidentAt] = useState(defaultIncidentLocalDatetime);
  const [reporterContact, setReporterContact] = useState("");
  const [parties, setParties] = useState<PartyDraft[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [consentGranted, setConsentGranted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<MetadataPayload>("/api/public/metadata")
      .then((res) => {
        if (!active) return;
        setMetadata(res.data);
        setCategoryId((prev) => prev || res.data.categories[0]?.id || "");
        setMetaError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setMetaError(
          err instanceof Error
            ? err.message
            : "Gagal memuat formulir laporan.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const maxFiles = metadata?.settings.maxAttachmentsPerReport ?? 5;
  const maxSizeMb = metadata?.settings.maxAttachmentSizeMb ?? 10;
  const selectedCategory = metadata?.categories.find(
    (c) => c.id === categoryId,
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;
    setFiles((prev) => [...prev, ...selected].slice(0, maxFiles));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const cleanedParties = parties
        .filter((p) => p.name.trim().length >= 2)
        .map((p) => ({
          party_role: p.party_role,
          name: p.name.trim(),
          class_or_relation: p.class_or_relation.trim() || null,
        }));

      const res = await apiFetch<{ reportId: string }>("/api/student/reports", {
        method: "POST",
        body: JSON.stringify({
          category_id: categoryId,
          reported_class_id: reportedClassId || null,
          title,
          chronology,
          location,
          incident_at: new Date(incidentAt).toISOString(),
          is_emergency: isEmergency,
          reporter_contact: reporterContact.trim() || null,
          parties: cleanedParties,
          consent_granted: consentGranted,
        }),
      });

      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        await fetch(`/api/student/reports/${res.data.reportId}/attachments`, {
          method: "POST",
          body: fd,
        });
      }

      router.push(`/student/reports/${res.data.reportId}`);
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal mengirim pengaduan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (metaError || !metadata) {
    return (
      <ErrorState
        message={metaError ?? "Metadata belum tersedia."}
        onRetry={() => {
          setLoading(true);
          setMetaError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EAF2FF] p-4 text-xs leading-relaxed text-[#142B4A]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <div>
          <p className="font-semibold">Kerahasiaan Terjaga</p>
          <p className="mt-0.5">
            Laporan ini tertaut ke identitasmu untuk memudahkan tindak lanjut dan
            konseling oleh Guru BK. Admin TI dan Manajemen tidak dapat membaca
            isi laporanmu. Ingin melapor tanpa nama?{" "}
            <Link href="/lapor" className="font-semibold text-[#2563EB] underline">
              Gunakan jalur anonim
            </Link>
            .
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detail Pengaduan</CardTitle>
          <CardDescription>
            Ceritakan kejadian dengan jelas agar Guru BK dapat menindaklanjuti
            secara tepat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="stu-cat">Kategori Pengaduan</Label>
            <Select
              id="stu-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {metadata.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
            {selectedCategory ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] p-3 text-xs text-[#475569]">
                <span>{selectedCategory.description}</span>
                <UrgencyBadge urgency={selectedCategory.default_urgency} />
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 p-4">
            <label className="flex items-start gap-3 text-sm font-medium text-[#991B1B]">
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => setIsEmergency(e.target.checked)}
                className="mt-1"
              />
              <span>
                Situasi <strong>darurat / bahaya langsung</strong> — butuhkan
                penanganan segera oleh Guru BK.
              </span>
            </label>
            {isEmergency || selectedCategory?.default_urgency === "critical" ? (
              <p className="mt-2 flex items-center gap-1.5 border-t border-[#FECACA] pt-2 text-xs text-[#7F1D1D]">
                <PhoneCall className="h-4 w-4 text-[#DC2626]" />
                <span>
                  Hotline Darurat: SAPA{" "}
                  <strong>{metadata.settings.emergencyHotlines.sapa129}</strong>{" "}
                  • Polisi{" "}
                  <strong>{metadata.settings.emergencyHotlines.polisi}</strong>
                </span>
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="stu-title">Ringkasan Singkat</Label>
            <Input
              id="stu-title"
              placeholder="Contoh: Ancaman melalui grup chat kelas"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="stu-chronology">Kronologi Kejadian</Label>
            <Textarea
              id="stu-chronology"
              rows={5}
              placeholder="Tuliskan urutan kejadian, siapa saja yang terlibat, dan apa yang kamu rasakan..."
              value={chronology}
              onChange={(e) => setChronology(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stu-location">Lokasi Kejadian</Label>
              <Input
                id="stu-location"
                placeholder="Koridor / Kelas / Media Sosial"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stu-incident-at">Waktu Kejadian</Label>
              <Input
                id="stu-incident-at"
                type="datetime-local"
                value={incidentAt}
                onChange={(e) => setIncidentAt(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stu-class">Kelas Terkait (Opsional)</Label>
              <Select
                id="stu-class"
                value={reportedClassId}
                onChange={(e) => setReportedClassId(e.target.value)}
              >
                <option value="">Sesuai kelas saya</option>
                {metadata.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stu-contact">
                Nomor WhatsApp Dihubungi (Opsional, E.164)
              </Label>
              <Input
                id="stu-contact"
                placeholder="+6281234567890"
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E2E8F0] p-4">
            <div className="flex items-center justify-between">
              <Label>Pihak Terlibat (Opsional)</Label>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={parties.length >= 10}
                onClick={() =>
                  setParties((prev) => [
                    ...prev,
                    { party_role: "witness", name: "", class_or_relation: "" },
                  ])
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Tambah Pihak</span>
              </Button>
            </div>
            {parties.map((party, idx) => (
              <div
                key={idx}
                className="grid gap-2 pt-2 sm:grid-cols-[160px_1fr_1fr_auto]"
              >
                <Select
                  value={party.party_role}
                  onChange={(e) =>
                    setParties((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              party_role: e.target.value as PartyRole,
                            }
                          : item,
                      ),
                    )
                  }
                >
                  {(Object.keys(PARTY_LABELS) as PartyRole[]).map((r) => (
                    <option key={r} value={r}>
                      {PARTY_LABELS[r]}
                    </option>
                  ))}
                </Select>
                <Input
                  placeholder="Nama"
                  value={party.name}
                  onChange={(e) =>
                    setParties((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  placeholder="Kelas / hubungan"
                  value={party.class_or_relation}
                  onChange={(e) =>
                    setParties((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, class_or_relation: e.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() =>
                    setParties((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Hapus pihak"
                >
                  <Trash2 className="h-4 w-4 text-[#DC2626]" />
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <Label htmlFor="stu-files" className="flex items-center gap-2">
              <FileUp className="h-4 w-4 text-[#2563EB]" />
              <span>
                Unggah Bukti (Opsional — maks {maxFiles} file, {maxSizeMb} MB/file)
              </span>
            </Label>
            <Input
              id="stu-files"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/mp4,audio/wav"
              onChange={handleFileChange}
            />
            {files.length > 0 ? (
              <ul className="space-y-1 pt-1 text-xs text-[#142B4A]">
                {files.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex justify-between">
                    <span>{f.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[#DC2626] hover:underline"
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EAF2FF]/60 p-4 text-xs leading-relaxed text-[#142B4A]">
            <input
              type="checkbox"
              checked={consentGranted}
              onChange={(e) => setConsentGranted(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Saya menyetujui pemrosesan laporan ini oleh Guru BK sekolah sesuai
              kebijakan privasi perlindungan siswa Rangkul.
            </span>
          </label>

          {submitError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={!consentGranted || submitting}
            className="w-full"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Mengirim Laporan..." : "Kirim Laporan"}</span>
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}
