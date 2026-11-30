"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  FolderTree,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Menu,
  School,
  Settings,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/shared/sign-out-button";

const ADMIN_NAV_ITEMS = [
  { href: "/admin", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/admin/classes", label: "Kelas", icon: School },
  { href: "/admin/students", label: "Siswa", icon: GraduationCap },
  { href: "/admin/teachers", label: "Guru & BK", icon: Users },
  { href: "/admin/categories", label: "Kategori", icon: FolderTree },
  { href: "/admin/users", label: "Akun Pengguna", icon: UserCog },
  { href: "/admin/settings", label: "Wablas & Sistem", icon: Settings },
  { href: "/admin/audit-logs", label: "Audit & Log WA", icon: FileText },
] as const;

interface AdminShellProps {
  adminName: string;
  children: React.ReactNode;
}

export function AdminShell({ adminName, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 shadow-sm">
              <Image
                src="/images/logo-smk-tjp-tuban.png"
                alt="Logo SMK TJP Tuban"
                width={40}
                height={40}
                className="h-9 w-9 object-contain"
              />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Rangkul Admin</p>
              <p className="text-[11px] text-[#93C5FD]">SMK TJP Tuban</p>
              <p className="text-xs text-[#CBD5E1]">{adminName}</p>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Navigasi Admin" className="space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#2563EB] text-white"
                    : "text-[#CBD5E1] hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-6">
        <div className="rounded-lg border border-white/15 bg-white/5 p-3 text-xs leading-relaxed text-[#CBD5E1]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
            <Lock className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
            <span>Batasan Privasi Aktif</span>
          </div>
          Admin mengelola master data &amp; log teknis tanpa akses ke isi
          laporan, bukti, chat, atau catatan konseling siswa.
        </div>
        <SignOutButton className="w-full border-white/20 bg-white/10 text-white hover:bg-white/20" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F7FD] text-[#142B4A] lg:flex">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#142B4A] via-[#173054] to-[#1E293B] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <Image
            src="/images/logo-smk-tjp-tuban.png"
            alt="Logo SMK TJP Tuban"
            width={28}
            height={28}
            className="h-7 w-7 rounded-md bg-white object-contain p-0.5"
          />
          <span className="text-sm font-bold">Rangkul Admin • SMK TJP Tuban</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 hover:bg-white/10"
          aria-label="Buka menu admin"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#142B4A]/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-gradient-to-b from-[#142B4A] via-[#173054] to-[#1E293B] p-5">
            {navContent}
          </aside>
        </div>
      ) : null}

      <aside className="hidden w-68 shrink-0 bg-gradient-to-b from-[#142B4A] via-[#173054] to-[#1E293B] p-5 lg:block">
        {navContent}
      </aside>

      <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
