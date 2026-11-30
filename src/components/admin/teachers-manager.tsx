"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, Users } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { ProfileRow } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

interface TeacherListItem {
  id: string;
  profile_id: string;
  nip: string | null;
  specialization: string | null;
  whatsapp_phone_e164: string | null;
  is_counselor: boolean;
  is_on_duty: boolean;
  is_active: boolean;
  profiles: {
    id: string;
    full_name: string;
    role: string;
    is_active: boolean;
  } | null;
}

export function TeachersManager() {
  const [teachers, setTeachers] = useState<TeacherListItem[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [profileId, setProfileId] = useState("");
  const [nip, setNip] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [isCounselor, setIsCounselor] = useState(true);
  const [isOnDuty, setIsOnDuty] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const reloadData = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: "1", limit: "50", search });
    Promise.all([
      apiFetch<TeacherListItem[]>(`/api/admin/teachers?${qs}`),
      apiFetch<ProfileRow[]>("/api/admin/users?page=1&limit=100"),
    ])
      .then(([tchRes, usrRes]) => {
        if (!active) return;
        setTeachers(tchRes.data);
        const counselorProfiles = usrRes.data.filter(
          (u) => u.role === "counselor" && u.is_active,
        );
        setProfiles(counselorProfiles);
        setProfileId((prev) => prev || counselorProfiles[0]?.id || "");
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat data guru.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, reloadTick]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch("/api/admin/teachers", {
        method: "POST",
        body: JSON.stringify({
          profile_id: profileId,
          nip: nip.trim() || null,
          specialization: specialization.trim() || null,
          whatsapp_phone_e164: whatsapp.trim() || null,
          is_counselor: isCounselor,
          is_on_duty: isOnDuty,
          is_active: true,
        }),
      });
      setNip("");
      setSpecialization("");
      setWhatsapp("");
      reloadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menambahkan guru.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleDuty(row: TeacherListItem) {
    await apiFetch(`/api/admin/teachers/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_on_duty: !row.is_on_duty }),
    });
    reloadData();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/admin/teachers/${id}`, { method: "DELETE" });
    reloadData();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">
          Manajemen Guru &amp; Konselor BK
        </h1>
        <p className="text-sm text-[#475569]">
          Atur profil Guru BK, nomor WhatsApp dinas penerima notifikasi, dan
          status piket darurat.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftarkan Guru / Guru BK</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="tch-profile">Akun Pengguna (Role BK)</Label>
              <Select
                id="tch-profile"
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                required
              >
                <option value="">Pilih akun</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tch-nip">NIP / NUPTK (Opsional)</Label>
              <Input
                id="tch-nip"
                placeholder="198801012015032001"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tch-spec">Spesialisasi</Label>
              <Input
                id="tch-spec"
                placeholder="Konseling Remaja & Trauma"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tch-wa">WhatsApp Dinas (E.164)</Label>
              <Input
                id="tch-wa"
                placeholder="+6281234567890"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-6 sm:col-span-2 lg:col-span-4">
              <label className="flex items-center gap-2 text-sm text-[#142B4A]">
                <input
                  type="checkbox"
                  checked={isCounselor}
                  onChange={(e) => setIsCounselor(e.target.checked)}
                />
                <span>Guru BK / Konselor Aktif</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-[#142B4A]">
                <input
                  type="checkbox"
                  checked={isOnDuty}
                  onChange={(e) => setIsOnDuty(e.target.checked)}
                />
                <span>Piket Penerima Notifikasi</span>
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
              {formError ? (
                <p className="text-xs text-[#DC2626]">{formError}</p>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={submitting || !profileId}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? "Menyimpan..." : "Simpan Guru"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-[#64748B]"
          aria-hidden="true"
        />
        <Input
          placeholder="Cari NIP atau spesialisasi..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={reloadData} />
      ) : teachers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum ada data guru"
          description="Buat akun ber-role counselor di menu Akun Pengguna terlebih dahulu, lalu tautkan di sini."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>NIP</TableHead>
              <TableHead>WhatsApp Dinas</TableHead>
              <TableHead>Peran BK</TableHead>
              <TableHead>Status Piket</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {teachers.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  {row.profiles?.full_name ?? "-"}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.nip ?? "-"}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.whatsapp_phone_e164 ?? "-"}
                </TableCell>
                <TableCell>
                  <Badge variant={row.is_counselor ? "blue" : "neutral"}>
                    {row.is_counselor ? "Guru BK" : "Guru Umum"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={row.is_on_duty ? "success" : "neutral"}>
                    {row.is_on_duty ? "Piket Aktif" : "Standby"}
                  </Badge>
                </TableCell>
                <TableCell className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleDuty(row)}
                  >
                    {row.is_on_duty ? "Lepas Piket" : "Tugaskan Piket"}
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label="Hapus guru"
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Data Guru?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Data guru{" "}
                          <strong>{row.profiles?.full_name ?? ""}</strong> akan
                          dihapus bila belum pernah menangani kasus.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(row.id)}
                          className="bg-[#DC2626] hover:bg-[#B91C1C]"
                        >
                          Ya, Hapus
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
