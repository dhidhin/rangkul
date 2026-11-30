"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarHeart,
  FilePlus2,
  LayoutDashboard,
} from "lucide-react";
import { cn } from "@/lib/utils";

const STUDENT_LINKS = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard },
  { href: "/student/reports/new", label: "Buat Laporan", icon: FilePlus2 },
  { href: "/student/counseling", label: "Konseling", icon: CalendarHeart },
  { href: "/perlindungan", label: "Perlindungan", icon: BookOpen },
] as const;

export function StudentTopNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigasi Siswa" className="hidden items-center gap-1 md:flex">
      {STUDENT_LINKS.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/student"
            ? pathname === "/student"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-[#EAF2FF] text-[#142B4A]"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#142B4A]",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function StudentBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi Bawah Siswa"
      className="fixed right-0 bottom-0 left-0 z-30 flex border-t border-[#E2E8F0] bg-white px-2 py-1.5 md:hidden"
    >
      {STUDENT_LINKS.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/student"
            ? pathname === "/student"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium",
              active ? "bg-[#EAF2FF] text-[#2563EB]" : "text-[#475569]",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
