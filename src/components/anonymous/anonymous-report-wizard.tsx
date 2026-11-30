"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileUp,
  Lock,
  PhoneCall,
  Plus,
  ShieldAlert,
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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { UrgencyBadge } from "@/components/shared/status-badge";
import { ErrorState } from "@/components/shared/error-state";

interface MetadataPayload {
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    description: string;
    default_urgency: UrgencyLevel;
  }>;
  classes: Array<{
    id: string;
    code: string;
    name: string;
    grade_level: number;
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

interface CreatedReportCredentials {
  reportNumber: string;
  accessToken: string;
  recoveryCode: string;
  expiresAt: string;
  isEmergency: boolean;
  uploadedFilesCount: number;
  failedUploads: string[];
}

const PARTY_ROLE_LABELS: Record<PartyRole, string> = {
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

export function AnonymousReportWizard() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [metadata, setMetadata] = useState<MetadataPayload | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [categoryId, setCategoryId] = useState("");
  const [reportedClassId, setReportedClassId] = useState("");
  const [isEmergency, setIsEmergency] = useState(false);
  const [title, setTitle] = useState("");
  const [chronology, setChronology] = useState("");
  const [location, setLocation] = useState("");
  const [incidentAt, setIncidentAt] = useState(defaultIncidentLocalDatetime);
  const [parties, setParties] = useState<PartyDraft[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [consentGranted, setConsentGranted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [credentials, setCredentials] =
    useState<CreatedReportCredentials | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<MetadataPayload>("/api/public/metadata")
      .then((res) => {
        if (!active) return;
        setMetadata(res.data);
        setCategoryId((prev) => prev || res.data.categories[0]?.id || "");
        setMetaError(null);
        setMetaLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setMetaError(
          err instanceof Error
            ? err.message
            : "Gagal memuat formulir pengaduan.",
        );
        setMetaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const selectedCategory = metadata?.categories.find(
    (c) => c.id === categoryId,
  );
  const maxFiles = metadata?.settings.maxAttachmentsPerReport ?? 5;
  const maxSizeMb = metadata?.settings.maxAttachmentSizeMb ?? 10;

  function handleAddParty() {
    if (parties.length >= 10) return;
    setParties((prev) => [
      ...prev,
      { party_role: "witness", name: "", class_or_relation: "" },
    ]);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;
    setFiles((prev) => [...prev, ...selected].slice(0, maxFiles));
  }

  async function handleCopy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard may be blocked in restricted browser contexts.
    }
  }

  function handleDownloadTxt(creds: CreatedReportCredentials) {
    const content = [
      "RANGKUL — KREDENSIAL PELACAKAN LAPORAN ANONIM",
      "Simpan berkas ini di tempat pribadi yang aman.",
      "",
      `Nomor Laporan : ${creds.reportNumber}`,
      `Token Akses   : ${creds.accessToken}`,
      `Kode Pemulihan: ${creds.recoveryCode}`,
      `Berlaku Hingga: ${new Date(creds.expiresAt).toLocaleDateString("id-ID")}`,
      "",
      "Gunakan Nomor Laporan + Token Akses di halaman /lacak untuk melihat status dan chat dengan Guru BK.",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rangkul-${creds.reportNumber}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit() {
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

      const res = await apiFetch<{
        reportNumber: string;
        accessToken: string;
        recoveryCode: string;
        expiresAt: string;
        isEmergency: boolean;
      }>("/api/anonymous/reports", {
        method: "POST",
        body: JSON.stringify({
          category_id: categoryId,
          reported_class_id: reportedClassId || null,
          title,
          chronology,
          location,
          incident_at: new Date(incidentAt).toISOString(),
          is_emergency: isEmergency,
          parties: cleanedParties,
          consent_granted: consentGranted,
        }),
      });

      const failedUploads: string[] = [];
      let uploadedFilesCount = 0;

      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const uploadRes = await fetch("/api/anonymous/attachments", {
          method: "POST",
          body: fd,
        });
        if (uploadRes.ok) {
          uploadedFilesCount += 1;
        } else {
          failedUploads.push(file.name);
        }
      }

      setCredentials({
        reportNumber: res.data.reportNumber,
        accessToken: res.data.accessToken,
        recoveryCode: res.data.recoveryCode,
        expiresAt: res.data.expiresAt,
        isEmergency: res.data.isEmergency,
        uploadedFilesCount,
        failedUploads,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal mengirim laporan anonim.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (metaLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (metaError || !metadata) {
    return (
      <ErrorState
        message={metaError ?? "Metadata formulir belum tersedia."}
        onRetry={() => {
          setMetaLoading(true);
          setMetaError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  if (credentials) {
    return (
      <Card className="border-[#FDE68A] bg-white">
        <CardHeader>
          <Badge variant="success" className="w-fit">
            Laporan Berhasil Diterima
          </Badge>
          <CardTitle className="mt-2 text-xl">
            Simpan Kredensial Rahasia Ini Sekarang
          </CardTitle>
          <CardDescription>
            Demi keamananmu, <strong>Token Akses</strong> dan{" "}
            <strong>Kode Pemulihan</strong> hanya ditampilkan{" "}
            <strong>satu kali ini saja</strong> dan tidak disimpan dalam bentuk
            teks asli di server kami.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {credentials.isEmergency ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
              <p className="font-semibold">
                Peringatan Darurat telah Dipicu ke Guru BK
              </p>
              <p className="mt-1 text-xs">
                Jika kamu masih berada dalam ancaman langsung, hubungi{" "}
                <strong>SAPA {metadata.settings.emergencyHotlines.sapa129}</strong>{" "}
                atau <strong>{metadata.settings.emergencyHotlines.polisi}</strong>.
              </p>
            </div>
          ) : null}

          {[
            { label: "Nomor Laporan", value: credentials.reportNumber },
            { label: "Token Akses", value: credentials.accessToken },
            { label: "Kode Pemulihan", value: credentials.recoveryCode },
          ].map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#475569]">
                  {item.label}
                </p>
                <p className="mt-0.5 break-all font-mono text-sm font-bold text-[#142B4A]">
                  {item.value}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(item.label, item.value)}
              >
                {copiedField === item.label ? (
                  <>
                    <Check className="h-4 w-4 text-[#16A36A]" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Salin</span>
                  </>
                )}
              </Button>
            </div>
          ))}

          {credentials.failedUploads.length > 0 ? (
            <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              Sebagian bukti gagal diunggah (
              {credentials.failedUploads.join(", ")}). Kamu masih bisa
              mengunggah ulang melalui halaman Lacak Laporan.
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleDownloadTxt(credentials)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Unduh Salinan (.txt)</span>
            </Button>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-sm text-[#142B4A]">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-1"
            />
            <span>
              Saya sudah menyalin atau mengunduh Nomor Laporan, Token Akses, dan
              Kode Pemulihan di tempat pribadi yang aman.
            </span>
          </label>

          <Button
            asChild={savedConfirmed}
            disabled={!savedConfirmed}
            className="w-full"
          >
            {savedConfirmed ? (
              <Link href="/lacak">
                Buka Halaman Lacak &amp; Chat Anonim →
              </Link>
            ) : (
              <span>Centang konfirmasi penyimpanan di atas untuk lanjut</span>
            )}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="blue">Langkah {step} dari 4</Badge>
        <div className="flex gap-1.5" aria-hidden="true">
          {[1, 2, 3, 4].map((s) => (
            <span
              key={s}
              className={`h-2 w-8 rounded-full ${
                s <= step ? "bg-[#2563EB]" : "bg-[#E2E8F0]"
              }`}
            />
          ))}
        </div>
      </div>

      {step === 1 ? (
        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#2563EB]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Perlindungan &amp; Kejujuran Anonimitas</CardTitle>
            <CardDescription>
              Sebelum mulai, pahami bagaimana Rangkul menjaga kerahasiaanmu.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-[#334155]">
            <div className="rounded-xl bg-[#EAF2FF] p-4 text-[#142B4A]">
              <p className="font-semibold">Yang Dilindungi oleh Rangkul:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
                <li>Tidak wajib login dan tidak ditautkan dengan profil/NISN siswa.</li>
                <li>Server tidak menyimpan alamat IP maupun sidik jari perangkat pada alur anonim.</li>
                <li>Foto bukti dibersihkan metadata lokasi GPS/kameranya (EXIF) secara otomatis.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[#78350F]">
              <p className="font-semibold">Batasan di Luar Kontrol Aplikasi:</p>
              <p className="mt-1 text-xs">
                Tidak ada sistem web yang dapat menjamin anonimitas absolut jika
                kamu melapor memakai Wi-Fi/perangkat sekolah yang dipantau,
                menyebutkan ciri khas dirimu di kronologi, atau mengunggah foto
                yang memperlihatkan wajah/identitasmu.
              </p>
            </div>

            <Button type="button" onClick={() => setStep(2)} className="w-full">
              <span>Saya Mengerti, Lanjutkan</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pilih Kategori &amp; Kondisi Keamanan</CardTitle>
            <CardDescription>
              Pilih kategori yang paling mendekati kejadian yang kamu alami atau
              saksikan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="anon-category">Kategori Pengaduan</Label>
              <Select
                id="anon-category"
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
                  Ini adalah situasi <strong>darurat / bahaya langsung</strong>{" "}
                  yang membutuhkan respons cepat Guru BK sekarang juga.
                </span>
              </label>

              {isEmergency || selectedCategory?.default_urgency === "critical" ? (
                <div className="mt-3 space-y-2 border-t border-[#FECACA] pt-3 text-xs text-[#7F1D1D]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <PhoneCall className="h-4 w-4 text-[#DC2626]" />
                    <span>Bantuan Darurat Tersedia Sekarang:</span>
                  </p>
                  <p>
                    • {metadata.settings.emergencyHotlines.school_bk_label} •
                    SAPA <strong>{metadata.settings.emergencyHotlines.sapa129}</strong> •
                    Polisi <strong>{metadata.settings.emergencyHotlines.polisi}</strong>
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Kembali</span>
              </Button>
              <Button
                type="button"
                disabled={!categoryId}
                onClick={() => setStep(3)}
              >
                <span>Lanjut ke Detail</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card>
          <CardHeader>
            <CardTitle>Ceritakan Kronologi Kejadian</CardTitle>
            <CardDescription>
              Tuliskan sejelas yang kamu rasa nyaman. Kamu tetap aman.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="anon-title">Ringkasan Singkat (5–160 karakter)</Label>
              <Input
                id="anon-title"
                placeholder="Contoh: Intimidasi di koridor dekat kantin"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="anon-chronology">
                Kronologi Lengkap (minimal 20 karakter)
              </Label>
              <Textarea
                id="anon-chronology"
                rows={5}
                placeholder="Ceritakan apa yang terjadi, kapan, siapa yang terlibat, dan dampak yang dirasakan..."
                value={chronology}
                onChange={(e) => setChronology(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="anon-location">Lokasi Kejadian</Label>
                <Input
                  id="anon-location"
                  placeholder="Kantin / Kelas / Grup Chat"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="anon-incident-at">Waktu Kejadian</Label>
                <Input
                  id="anon-incident-at"
                  type="datetime-local"
                  value={incidentAt}
                  onChange={(e) => setIncidentAt(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="anon-class">Kelas Terkait (Opsional)</Label>
                <Select
                  id="anon-class"
                  value={reportedClassId}
                  onChange={(e) => setReportedClassId(e.target.value)}
                >
                  <option value="">Tidak memilih kelas</option>
                  {metadata.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] p-4">
              <div className="flex items-center justify-between">
                <Label>Pihak Terlibat (Opsional)</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleAddParty}
                  disabled={parties.length >= 10}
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
                    {(Object.keys(PARTY_ROLE_LABELS) as PartyRole[]).map((r) => (
                      <option key={r} value={r}>
                        {PARTY_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                  <Input
                    placeholder="Nama / inisial"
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
                    placeholder="Kelas / hubungan (opsional)"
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
              <Label htmlFor="anon-files" className="flex items-center gap-2">
                <FileUp className="h-4 w-4 text-[#2563EB]" />
                <span>
                  Unggah Bukti (Opsional — maks {maxFiles} file, {maxSizeMb} MB/file)
                </span>
              </Label>
              <Input
                id="anon-files"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/mp4,audio/wav"
                onChange={handleFileChange}
              />
              <p className="text-xs text-[#64748B]">
                Format: JPG, PNG, WEBP, PDF, MP3, M4A, WAV. Metadata EXIF foto
                otomatis dibersihkan.
              </p>
              {files.length > 0 ? (
                <ul className="space-y-1 pt-1 text-xs text-[#142B4A]">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center justify-between">
                      <span>
                        {f.name} ({Math.ceil(f.size / 1024)} KB)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((prev) => prev.filter((_, idx) => idx !== i))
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

            <div className="flex justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Kembali</span>
              </Button>
              <Button
                type="button"
                disabled={
                  title.trim().length < 5 ||
                  chronology.trim().length < 20 ||
                  location.trim().length < 2
                }
                onClick={() => setStep(4)}
              >
                <span>Tinjau Laporan</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 4 ? (
        <Card>
          <CardHeader>
            <CardTitle>Tinjau &amp; Kirim Laporan Anonim</CardTitle>
            <CardDescription>
              Pastikan informasi sudah sesuai sebelum dikirim ke tim Guru BK.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-2 rounded-xl bg-[#F8FAFC] p-4 border border-[#E2E8F0]">
              <p>
                <strong>Kategori:</strong> {selectedCategory?.name}
              </p>
              <p>
                <strong>Ringkasan:</strong> {title}
              </p>
              <p>
                <strong>Lokasi &amp; Waktu:</strong> {location} (
                {new Date(incidentAt).toLocaleString("id-ID")})
              </p>
              <p>
                <strong>Lampiran Bukti:</strong> {files.length} file
              </p>
              {isEmergency ? (
                <Badge variant="critical" className="mt-1">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Laporan Darurat (Kritis)
                </Badge>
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
                Saya menyatakan laporan ini dibuat dengan itikad baik untuk
                perlindungan siswa dan menyetujui pemrosesan data rahasia oleh
                Guru BK sesuai kebijakan privasi Rangkul (UU PDP).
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

            <div className="flex justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setStep(3)}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Ubah Detail</span>
              </Button>
              <Button
                type="button"
                disabled={!consentGranted || submitting}
                onClick={handleSubmit}
              >
                {submitting ? "Mengirim secara aman..." : "Kirim Laporan Anonim"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
