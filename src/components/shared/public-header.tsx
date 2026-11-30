"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { QuickExitButton } from "@/components/shared/quick-exit-button";

const PUBLIC_NAV = [
  { href: "/lapor", label: "Lapor Anonim" },
  { href: "/lacak", label: "Lacak & Chat" },
  { href: "/perlindungan", label: "Perlindungan Siswa" },
] as const;

export function PublicHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-[#DCE6F5] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 ring-1 ring-[#DCE6F5] shadow-2xs">
            <Image
              src="/images/logo-smk-tjp-tuban.png"
              alt="Logo SMK TJP Tuban"
              width={40}
              height={40}
              className="h-9 w-9 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-[#142B4A]">
              Rangkul
            </p>
            <p className="hidden truncate text-xs text-[#475569] sm:block">
              SMK TJP Tuban • Ruang Aman Siswa
            </p>
          </div>
        </Link>

        <nav
          aria-label="Navigasi Publik"
          className="hidden items-center gap-1.5 md:flex"
        >
          {PUBLIC_NAV.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3.5 py-2 text-sm font-medium transition-all",
                  active
                    ? "bg-[#EAF2FF] font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                    : "text-[#475569] hover:bg-[#EAF2FF]/60 hover:text-[#142B4A]",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Masuk</span>
            </Link>
          </Button>
          <QuickExitButton />
        </div>
      </div>

      <nav
        aria-label="Navigasi Cepat Mobile"
        className="flex border-t border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 md:hidden"
      >
        {PUBLIC_NAV.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex-1 rounded-md py-1.5 text-center text-xs font-medium",
                active
                  ? "bg-[#EAF2FF] text-[#142B4A]"
                  : "text-[#475569]",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
