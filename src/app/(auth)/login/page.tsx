import Image from "next/image";
import Link from "next/link";
import { Lock, Sparkles, Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "@/components/auth/login-form";
import { QuickExitButton } from "@/components/shared/quick-exit-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen text-[#142B4A]">
      <header className="border-b border-[#DCE6F5] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 ring-1 ring-[#DCE6F5] shadow-2xs">
              <Image
                src="/images/logo-smk-tjp-tuban.png"
                alt="Logo SMK TJP Tuban"
                width={40}
                height={40}
                className="h-9 w-9 object-contain"
              />
            </div>
            <div>
              <span className="block text-base font-bold text-[#142B4A]">
                Rangkul
              </span>
              <span className="hidden text-xs text-[#475569] sm:block">
                SMK TJP Tuban • Ruang Aman dan Peduli Siswa
              </span>
            </div>
          </Link>
          <QuickExitButton />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-12"
      >
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F223D] via-[#142B4A] to-[#2563EB] p-6 text-white shadow-lg sm:p-8 lg:col-span-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <Image
                  src="/images/logo-smk-tjp-tuban.png"
                  alt="Logo SMK TJP Tuban"
                  width={18}
                  height={18}
                  className="h-4.5 w-4.5 rounded-xs bg-white object-contain p-0.5"
                />
                <span>SMK TJP Tuban</span>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-[#EAF2FF]">
                <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" aria-hidden="true" />
                <span>Berani Bercerita, Aman Terlindungi</span>
              </div>
            </div>

            <h1 className="text-xl font-bold leading-snug text-white sm:text-2xl">
              Portal Terpadu Perlindungan &amp; Konseling Sekolah
            </h1>

            <p className="text-xs leading-relaxed text-[#E2E8F0] sm:text-sm">
              Akses terpisah dengan kontrol otorisasi ketat untuk{" "}
              <strong>Siswa</strong>, <strong>Guru BK</strong>,{" "}
              <strong>Admin</strong>, dan <strong>Manajemen Sekolah</strong>.
            </p>

            <div className="overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-1.5 backdrop-blur-xs">
              <Image
                src="/images/counseling-support.png"
                alt="Pendampingan aman bersama Guru BK di ruang konseling sekolah"
                width={1200}
                height={900}
                className="h-44 w-full rounded-xl object-cover sm:h-56"
              />
            </div>

            <div className="grid gap-2 text-xs text-[#EAF2FF] sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <Lock className="h-4 w-4 shrink-0 text-[#93C5FD]" aria-hidden="true" />
                <span>Data kasus &amp; konseling terenkripsi</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <Users className="h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                <span>Lapor tanpa login lewat /lapor</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6">
          <Card className="mx-auto max-w-md border-[#DCE6F5] shadow-xl shadow-blue-950/10">
            <CardHeader>
              <CardTitle>Masuk ke Portal Rangkul</CardTitle>
              <CardDescription>
                Gunakan akun sekolah Anda (Siswa, Guru BK, Admin, atau
                Manajemen). Untuk membuat pengaduan secara anonim, Anda tidak
                perlu masuk.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <LoginForm
                nextPath={params.next ?? null}
                initialError={params.error ?? null}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#475569]">
                <Link
                  href="/lapor"
                  className="font-semibold text-[#142B4A] hover:text-[#2563EB] hover:underline"
                >
                  Buat Laporan Anonim →
                </Link>
                <Link
                  href="/"
                  className="font-medium text-[#2563EB] hover:underline"
                >
                  Kembali ke Beranda
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
