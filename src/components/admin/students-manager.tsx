"use client";

import { useCallback, useEffect, useState } from "react";
import { GraduationCap, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { ClassRow, ProfileRow } from "@/types/database";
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

interface StudentListItem {
  id: string;
  nisn: string;
  class_id: string;
  profile_id: string | null;
  is_active: boolean;
  classes: { id: string; code: string; name: string } | null;
  profiles: { id: string; full_name: string } | null;
}

export function StudentsManager() {
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [studentProfiles, setStudentProfiles] = useState<ProfileRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [nisn, setNisn] = useState("");
  const [classId, setClassId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");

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
      apiFetch<StudentListItem[]>(`/api/admin/students?${qs}`),
      apiFetch<ClassRow[]>("/api/admin/classes?page=1&limit=100"),
      apiFetch<ProfileRow[]>("/api/admin/users?page=1&limit=100"),
    ])
      .then(([stuRes, clsRes, usrRes]) => {
        if (!active) return;
        setStudents(stuRes.data);
        setClasses(clsRes.data.filter((c) => c.is_active));
        setStudentProfiles(
          usrRes.data.filter((u) => u.role === "student" && u.is_active),
        );
        setClassId((prev) => prev || clsRes.data[0]?.id || "");
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat data siswa.",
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
      await apiFetch("/api/admin/students", {
        method: "POST",
        body: JSON.stringify({
          nisn,
          class_id: classId,
          profile_id: profileId || null,
          guardian_phone: guardianPhone.trim() || null,
          is_active: true,
        }),
      });
      setNisn("");
      setProfileId("");
      setGuardianPhone("");
      reloadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menambahkan siswa.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(row: StudentListItem) {
    await apiFetch(`/api/admin/students/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !row.is_active }),
    });
    reloadData();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/admin/students/${id}`, { method: "DELETE" });
    reloadData();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">Manajemen Siswa</h1>
        <p className="text-sm text-[#475569]">
          Daftarkan data induk siswa dan tautkan ke kelas serta akun login
          siswa. Nomor telepon wali dienkripsi di server.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Data Siswa</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="stu-nisn">NISN</Label>
              <Input
                id="stu-nisn"
                placeholder="0099110001"
                value={nisn}
                onChange={(e) => setNisn(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stu-class">Kelas</Label>
              <Select
                id="stu-class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                required
              >
                <option value="">Pilih kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stu-profile">Akun Siswa (Opsional)</Label>
              <Select
                id="stu-profile"
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
              >
                <option value="">Belum ditautkan</option>
                {studentProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stu-guardian">WA Wali (Opsional, E.164)</Label>
              <Input
                id="stu-guardian"
                placeholder="+6281234567890"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
              {formError ? (
                <p className="text-xs text-[#DC2626]">{formError}</p>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={submitting || !classId}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? "Menyimpan..." : "Simpan Siswa"}</span>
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
          placeholder="Cari NISN siswa..."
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
      ) : students.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Belum ada data siswa"
          description="Tambahkan data siswa melalui formulir di atas setelah membuat kelas."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>NISN</TableHead>
              <TableHead>Nama Akun</TableHead>
              <TableHead>Kelas</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs font-semibold">
                  {row.nisn}
                </TableCell>
                <TableCell>
                  {row.profiles?.full_name ?? (
                    <span className="text-xs text-[#64748B]">
                      Belum ditautkan
                    </span>
                  )}
                </TableCell>
                <TableCell>{row.classes?.name ?? "-"}</TableCell>
                <TableCell>
                  <Badge variant={row.is_active ? "success" : "neutral"}>
                    {row.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                <TableCell className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleActive(row)}
                  >
                    {row.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus siswa ${row.nisn}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Data Siswa?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Data induk siswa dengan NISN{" "}
                          <strong>{row.nisn}</strong> akan dihapus permanen bila
                          tidak memiliki riwayat laporan atau sesi konseling.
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
