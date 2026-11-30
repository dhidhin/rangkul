"use client";

import { useCallback, useEffect, useState } from "react";
import { FolderTree, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { CategoryRow } from "@/types/database";
import { URGENCY_LEVELS, type UrgencyLevel } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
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
import { UrgencyBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";

export function CategoriesManager() {
  const [items, setItems] = useState<CategoryRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [defaultUrgency, setDefaultUrgency] = useState<UrgencyLevel>("medium");
  const [displayOrder, setDisplayOrder] = useState("10");

  const [reloadTick, setReloadTick] = useState(0);

  const reloadCategories = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: "1", limit: "50", search });
    apiFetch<CategoryRow[]>(`/api/admin/categories?${qs}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Gagal memuat kategori.");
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
      await apiFetch("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({
          slug,
          name,
          description,
          default_urgency: defaultUrgency,
          display_order: Number(displayOrder),
          is_active: true,
        }),
      });
      setSlug("");
      setName("");
      setDescription("");
      reloadCategories();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menambahkan kategori.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(row: CategoryRow) {
    await apiFetch(`/api/admin/categories/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !row.is_active }),
    });
    reloadCategories();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/admin/categories/${id}`, { method: "DELETE" });
    reloadCategories();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">
          Manajemen Kategori Pengaduan
        </h1>
        <p className="text-sm text-[#475569]">
          Atur kategori yang tampil di formulir siswa beserta tingkat urgensi
          bawaan.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Kategori Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cat-slug">Slug</Label>
              <Input
                id="cat-slug"
                placeholder="intimidasi-digital"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Nama Kategori</Label>
              <Input
                id="cat-name"
                placeholder="Intimidasi Digital"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-urgency">Urgensi Bawaan</Label>
              <Select
                id="cat-urgency"
                value={defaultUrgency}
                onChange={(e) =>
                  setDefaultUrgency(e.target.value as UrgencyLevel)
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
              <Label htmlFor="cat-order">Urutan Tampil</Label>
              <Input
                id="cat-order"
                type="number"
                min={0}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="cat-desc">Deskripsi Ramah Siswa</Label>
              <Textarea
                id="cat-desc"
                placeholder="Jelaskan secara singkat dan menenangkan jenis kejadian yang masuk kategori ini..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
              {formError ? (
                <p className="text-xs text-[#DC2626]">{formError}</p>
              ) : (
                <span />
              )}
              <Button type="submit" disabled={submitting}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? "Menyimpan..." : "Simpan Kategori"}</span>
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
          placeholder="Cari nama atau slug kategori..."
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
        <ErrorState message={error} onRetry={reloadCategories} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="Belum ada kategori pengaduan"
          description="Tambahkan kategori pengaduan baru menggunakan formulir di atas."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Urutan</TableHead>
              <TableHead>Nama &amp; Slug</TableHead>
              <TableHead>Urgensi Bawaan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs">
                  {row.display_order}
                </TableCell>
                <TableCell>
                  <p className="font-medium text-[#142B4A]">{row.name}</p>
                  <p className="font-mono text-xs text-[#64748B]">{row.slug}</p>
                </TableCell>
                <TableCell>
                  <UrgencyBadge urgency={row.default_urgency} />
                </TableCell>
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
                        aria-label={`Hapus kategori ${row.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Kategori?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Kategori <strong>{row.name}</strong> tidak dapat
                          dihapus jika sudah digunakan pada laporan yang masuk.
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
