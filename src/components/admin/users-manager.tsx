"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, UserCog } from "lucide-react";
import { apiFetch } from "@/lib/api/client-fetch";
import type { ProfileRow } from "@/types/database";
import { USER_ROLES, type UserRole } from "@/types/domain";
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

export function UsersManager() {
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [phone, setPhone] = useState("");

  const [reloadTick, setReloadTick] = useState(0);

  const reloadUsers = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: "1", limit: "50", search });
    apiFetch<ProfileRow[]>(`/api/admin/users?${qs}`)
      .then((res) => {
        if (!active) return;
        setUsers(res.data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar pengguna.",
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
      await apiFetch("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          role,
          phone_e164: phone.trim() || null,
          is_active: true,
        }),
      });
      setEmail("");
      setPassword("");
      setFullName("");
      setPhone("");
      reloadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal membuat akun.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(row: ProfileRow, nextRole: UserRole) {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      reloadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui role akun.",
      );
    }
  }

  async function handleToggleActive(row: ProfileRow) {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !row.is_active }),
      });
      reloadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui status akun.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#142B4A]">
          Manajemen Akun &amp; Role
        </h1>
        <p className="text-sm text-[#475569]">
          Buat akun baru dan atur role (student, counselor, admin, management).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Buat Akun Pengguna Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5">
              <Label htmlFor="usr-name">Nama Lengkap</Label>
              <Input
                id="usr-name"
                placeholder="Nama lengkap"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usr-email">Email</Label>
              <Input
                id="usr-email"
                type="email"
                placeholder="akun@sekolah.sch.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usr-pass">Kata Sandi Awal</Label>
              <Input
                id="usr-pass"
                type="password"
                placeholder="Min 10 karakter (Aa1...)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usr-role">Role</Label>
              <Select
                id="usr-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="usr-phone">Telepon E.164 (Opsional)</Label>
              <Input
                id="usr-phone"
                placeholder="+6281234567890"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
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
                <span>{submitting ? "Membuat akun..." : "Buat Akun"}</span>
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
          placeholder="Cari nama pengguna..."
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
        <ErrorState message={error} onRetry={reloadUsers} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title="Belum ada pengguna ditemukan"
          description="Tambahkan akun pengguna melalui formulir di atas."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama Lengkap</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <p className="font-medium text-[#142B4A]">{row.full_name}</p>
                  <p className="font-mono text-xs text-[#64748B]">{row.id}</p>
                </TableCell>
                <TableCell>
                  <Select
                    aria-label={`Role untuk ${row.full_name}`}
                    value={row.role}
                    onChange={(e) =>
                      handleRoleChange(row, e.target.value as UserRole)
                    }
                    className="h-9 max-w-40"
                  >
                    {USER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </Select>
                </TableCell>
                <TableCell>
                  <Badge variant={row.is_active ? "success" : "neutral"}>
                    {row.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" size="sm" variant="outline">
                        {row.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {row.is_active
                            ? "Nonaktifkan Akun?"
                            : "Aktifkan Kembali Akun?"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          Status akses untuk <strong>{row.full_name}</strong>{" "}
                          akan diperbarui segera pada sesi berikutnya.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleToggleActive(row)}
                        >
                          Konfirmasi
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
