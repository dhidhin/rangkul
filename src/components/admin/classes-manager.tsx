"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, School, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { ClassRow } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export function ClassesManager() {
  const [items, setItems] = useState<ClassRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("10");
  const [academicYear, setAcademicYear] = useState("2026/2027");

  const [reloadTick, setReloadTick] = useState(0);

  const reloadClasses = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: "1", limit: "50", search });
    apiFetch<ClassRow[]>(`/api/admin/classes?${qs}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Gagal memuat kelas.");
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
      await apiFetch("/api/admin/classes", {
        method: "POST",
        body: JSON.stringify({
          code,
          name,
          grade_level: Number(gradeLevel),
          academic_year: academicYear,
          is_active: true,
        }),
      });
      setCode("");
      setName("");
      reloadClasses();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menambahkan kelas.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(row: ClassRow) {
    await apiFetch(`/api/admin/classes/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !row.is_active }),
    });
    reloadClasses();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/admin/classes/${id}`, { method: "DELETE" });
    reloadClasses();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">Manajemen Kelas</h1>
        <p className="text-sm text-[#475569]">
          Kelola daftar kelas aktif untuk referensi data siswa dan statistik
          agregat terproteksi.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Kelas Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5">
              <Label htmlFor="class-code">Kode Kelas</Label>
              <Input
                id="class-code"
                placeholder="X-IPA-1"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="class-name">Nama Kelas</Label>
              <Input
                id="class-name"
                placeholder="Kelas X IPA 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="class-grade">Tingkat (1–12)</Label>
              <Input
                id="class-grade"
                type="number"
                min={1}
                max={12}
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="class-year">Tahun Ajaran</Label>
              <Input
                id="class-year"
                placeholder="2026/2027"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-5">
              {formError ? (
                <p className="text-xs text-[#DC2626]">{formError}</p>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={submitting}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? "Menyimpan..." : "Simpan Kelas"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search
            className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <Input
            placeholder="Cari kode atau nama kelas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={reloadClasses} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={School}
          title="Belum ada data kelas"
          description="Tambahkan kelas pertama menggunakan formulir di atas."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Tingkat</TableHead>
              <TableHead>Tahun Ajaran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs font-semibold">
                  {row.code}
                </TableCell>
                <TableCell>{row.name}</TableCell>
                <TableCell>Kelas {row.grade_level}</TableCell>
                <TableCell>{row.academic_year}</TableCell>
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
                        aria-label={`Hapus kelas ${row.code}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Kelas?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Kelas <strong>{row.name}</strong> akan dihapus
                          permanen bila tidak memiliki siswa tertaut.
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
