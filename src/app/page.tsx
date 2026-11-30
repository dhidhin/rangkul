import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  Globe,
  HeartHandshake,
  Lock,
  MessageCircleWarning,
  MessageSquareLock,
  PhoneCall,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PublicHeader } from "@/components/shared/public-header";

const BULLYING_FORMS = [
  {
    title: "Bullying Fisik",
    icon: ShieldAlert,
    badgeClass: "bg-[#FEE2E2] text-[#B91C1C]",
    cardClass: "border-[#FECACA] bg-gradient-to-br from-white to-[#FFF5F5]",
    description:
      "Memukul, mendorong, menendang, menjegal, merusak atau mengambil paksa barang milik teman.",
  },
  {
    title: "Bullying Verbal",
    icon: MessageCircleWarning,
    badgeClass: "bg-[#FEF3C7] text-[#B45309]",
    cardClass: "border-[#FDE68A] bg-gradient-to-br from-white to-[#FFFBEB]",
    description:
      "Mengejek, memberi julukan merendahkan, menghina fisik atau latar belakang, hingga mengancam secara lisan.",
  },
  {
    title: "Bullying Sosial & Pengucilan",
    icon: Users,
    badgeClass: "bg-[#EDE9FE] text-[#6D28D9]",
    cardClass: "border-[#DDD6FE] bg-gradient-to-br from-white to-[#F5F3FF]",
    description:
      "Sengaja mengucilkan dari pergaulan, menyebarkan gosip atau fitnah, dan mempermalukan di depan orang lain.",
  },
  {
    title: "Cyberbullying (Siber)",
    icon: Globe,
    badgeClass: "bg-[#DBEAFE] text-[#1D4ED8]",
    cardClass: "border-[#BFDBFE] bg-gradient-to-br from-white to-[#EFF6FF]",
    description:
      "Komentar jahat di media sosial, penyebaran foto/video tanpa izin, doxing, atau ancaman lewat grup chat.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen text-[#142B4A]">
      <PublicHeader />

      <main
        id="main-content"
        className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* Split Branded Hero Section */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F223D] via-[#142B4A] to-[#2563EB] p-6 text-white shadow-xl shadow-blue-950/15 sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#38BDF8]/20 blur-3xl"
          />

          <div className="relative grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                  <Image
                    src="/images/logo-smk-tjp-tuban.png"
                    alt="Logo SMK TJP Tuban"
                    width={20}
                    height={20}
                    className="h-5 w-5 rounded-sm bg-white object-contain p-0.5"
                  />
                  <span>SMK TJP Tuban</span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-[#EAF2FF] backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" aria-hidden="true" />
                  <span>Berani Bercerita, Aman Terlindungi</span>
                </div>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.5rem] lg:leading-tight">
                Kamu tidak sendirian. Ceritakan dengan aman tanpa rasa takut.
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#E2E8F0] sm:text-base">
                <strong>Rangkul — SMK TJP Tuban</strong> (SMK Taruna Jaya Prawira
                Tuban) adalah ruang aman sekolah untuk melaporkan perundungan
                (<em>bullying</em>), kekerasan, atau meminta pendampingan Guru BK
                secara <strong>anonim tanpa login</strong> maupun melalui akun
                siswa terverifikasi.
              </p>

              <div className="flex flex-wrap gap-2 text-xs text-[#EAF2FF]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                  <span>Tanpa Catat IP (Alur Anonim)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
                  <Lock className="h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" />
                  <span>Kronologi Terenkripsi AES-256</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
                  <HeartHandshake className="h-3.5 w-3.5 text-[#FDE047]" aria-hidden="true" />
                  <span>Respons Kritis &le; 15 Menit</span>
                </span>
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
                <Button
                  asChild
                  size="lg"
                  className="bg-white from-white to-white font-semibold text-[#142B4A] shadow-md hover:bg-[#EAF2FF] hover:from-[#EAF2FF] hover:to-[#EAF2FF]"
                >
                  <Link href="/lapor">
                    <FilePlus2 className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                    <span>Buat Laporan Anonim</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/35 bg-white/10 text-white backdrop-blur-xs hover:bg-white/20"
                >
                  <Link href="/lacak">
                    <SearchCheck className="h-5 w-5" aria-hidden="true" />
                    <span>Lacak &amp; Chat Laporan</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="ghost"
                  className="text-[#EAF2FF] hover:bg-white/15 hover:text-white"
                >
                  <Link href="/perlindungan">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                    <span>Edukasi Bullying &amp; Hak Siswa</span>
                  </Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-2 shadow-2xl backdrop-blur-xs">
                <Image
                  src="/images/hero-safe-school.png"
                  alt="Siswa sekolah saling mendukung di halaman sekolah yang aman dan ramah"
                  width={1200}
                  height={900}
                  priority
                  className="h-auto w-full rounded-xl object-cover"
                />
                <div className="mt-2 flex items-center justify-between gap-2 px-2 py-1 text-xs text-[#EAF2FF]">
                  <span className="font-medium">
                    Lingkungan Belajar Aman untuk Semua
                  </span>
                  <Badge className="border-0 bg-[#16A36A] text-white">
                    Rahasia Terjaga
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bullying Education & Awareness Section */}
        <section aria-labelledby="bullying-edu-title" className="space-y-6">
          <div className="grid items-center gap-6 rounded-3xl border border-[#DCE6F5] bg-white p-6 shadow-[0_10px_30px_-12px_rgba(20,43,74,0.12)] sm:p-8 lg:grid-cols-12">
            <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#EAF2FF] lg:col-span-5">
              <Image
                src="/images/stop-bullying-awareness.png"
                alt="Ilustrasi solidaritas siswa melawan perundungan dengan perisai perlindungan"
                width={1200}
                height={900}
                className="h-auto w-full object-cover"
              />
            </div>

            <div className="space-y-4 lg:col-span-7">
              <Badge variant="blue" className="w-fit">
                Informasi Penting Tentang Bullying
              </Badge>
              <h2
                id="bullying-edu-title"
                className="text-xl font-bold tracking-tight text-[#142B4A] sm:text-2xl"
              >
                Apa Itu Bullying? Bukan Sekadar Bercanda — Ini 3 Cirinya
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                <em>Bullying</em> (perundungan) adalah tindakan menyakiti yang
                terjadi di sekolah maupun dunia maya dan{" "}
                <strong className="text-[#142B4A]">
                  tidak pernah menjadi kesalahan korban
                </strong>
                . Sebuah perlakuan termasuk perundungan apabila memiliki tiga
                unsur berikut:
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EAF2FF]/70 p-3.5">
                  <p className="text-sm font-bold text-[#142B4A]">1. Disengaja</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                    Bertujuan menyakiti fisik, mempermalukan, atau menekan
                    perasaan orang lain.
                  </p>
                </div>
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                  <p className="text-sm font-bold text-[#92400E]">2. Berulang</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#78350F]">
                    Terjadi berkali-kali atau berpotensi terus berlanjut jika
                    tidak dihentikan.
                  </p>
                </div>
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                  <p className="text-sm font-bold text-[#991B1B]">
                    3. Ketimpangan Kuasa
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D]">
                    Pelaku memanfaatkan kekuatan fisik, jumlah kelompok, atau
                    popularitas agar korban sulit membela diri.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BULLYING_FORMS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className={item.cardClass}>
                  <CardHeader className="pb-3">
                    <div
                      className={`mb-2 flex h-10 w-10 items-center justify-center rounded-xl ${item.badgeClass}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Warning Signs, Bystander Support & Digital Evidence Guide */}
        <section
          aria-label="Panduan Menghadapi Bullying dan Bukti Aman"
          className="grid gap-6 lg:grid-cols-2"
        >
          <Card className="overflow-hidden border-[#C7D2FE] bg-gradient-to-br from-white to-[#F5F7FF]">
            <div className="p-4 pb-0">
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
                <Image
                  src="/images/counseling-support.png"
                  alt="Guru BK mendampingi siswa berdiskusi secara aman dan hangat di ruang konseling"
                  width={1200}
                  height={900}
                  className="h-52 w-full object-cover sm:h-56"
                />
              </div>
            </div>
            <CardHeader>
              <Badge variant="success" className="w-fit">
                Dukungan &amp; Peran Teman (Upstander)
              </Badge>
              <CardTitle>Jangan Diam saat Melihat Perundungan</CardTitle>
              <CardDescription>
                Perubahan perilaku seperti enggan masuk sekolah, menarik diri,
                atau nilai turun drastis bisa menjadi tanda temanmu butuh
                pertolongan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-[#334155]">
              <p className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]"
                  aria-hidden="true"
                />
                <span>
                  Dengarkan tanpa menghakimi dan temani korban ke area yang aman.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]"
                  aria-hidden="true"
                />
                <span>
                  Kamu boleh melapor sebagai <strong>saksi anonim</strong> di
                  Rangkul jika khawatir terhadap keselamatanmu.
                </span>
              </p>
            </CardContent>
          </Card>

          <Card className="overflow-hidden border-[#BFDBFE] bg-gradient-to-br from-white to-[#EFF6FF]">
            <div className="p-4 pb-0">
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
                <Image
                  src="/images/digital-safety.png"
                  alt="Siswa terlindungi dari perundungan siber oleh perisai keamanan digital"
                  width={1200}
                  height={900}
                  className="h-52 w-full object-cover sm:h-56"
                />
              </div>
            </div>
            <CardHeader>
              <Badge variant="blue" className="w-fit">
                Keselamatan Digital &amp; Simpan Bukti
              </Badge>
              <CardTitle>Langkah Cerdas Saat Mengalami Cyberbullying</CardTitle>
              <CardDescription>
                Simpan bukti sebelum memblokir pelaku agar sekolah bisa
                menindaklanjuti secara objektif.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-[#334155]">
              <p className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                  aria-hidden="true"
                />
                <span>
                  Jangan membalas provokasi pelaku; ambil tangkapan layar
                  (<em>screenshot</em>) berisi tanggal, pesan, dan nama akun.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                  aria-hidden="true"
                />
                <span>
                  Unggah bukti melalui Rangkul — sistem otomatis membersihkan
                  metadata lokasi GPS foto (EXIF) demi privasimu.
                </span>
              </p>
            </CardContent>
          </Card>
        </section>

        {/* How Safe Reporting Works */}
        <section aria-label="Cara Kerja Pelaporan Aman" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#142B4A]">
                Cara Kerja Pelaporan Aman di Rangkul
              </h2>
              <p className="text-sm text-[#475569]">
                Tiga langkah sederhana agar suara kamu didengar dengan
                perlindungan maksimal.
              </p>
            </div>
            <Link
              href="/perlindungan"
              className="text-sm font-semibold text-[#2563EB] hover:underline"
            >
              Baca Panduan Lengkap Hak &amp; Anti-Bullying →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="border-t-4 border-t-[#2563EB]">
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-xs">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-base">
                  1. Tanpa Akun &amp; Terisolasi
                </CardTitle>
                <CardDescription>
                  Laporan anonim tidak ditautkan dengan profil atau NISN siswa
                  dan tidak mencatat alamat IP maupun identitas perangkat di
                  database.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-t-4 border-t-[#16A36A]">
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#16A36A] to-[#15803D] text-white shadow-xs">
                  <MessageSquareLock className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-base">
                  2. Token &amp; Chat Rahasia
                </CardTitle>
                <CardDescription>
                  Kamu menerima nomor laporan, token akses, dan kode pemulihan
                  satu kali untuk memantau progres dan berkomunikasi dengan Guru
                  BK.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="border-t-4 border-t-[#4F46E5]">
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#4338CA] text-white shadow-xs">
                  <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-base">
                  3. Pendampingan Empatik
                </CardTitle>
                <CardDescription>
                  Guru BK memverifikasi kasus, menjaga kerahasiaan bukti, serta
                  memberikan respons darurat cepat untuk situasi berisiko
                  tinggi.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* Emergency Helplines */}
        <Card className="border-[#FCA5A5] bg-gradient-to-r from-[#FEF2F2] via-[#FFF5F5] to-[#FFFBEB]">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DC2626] text-white">
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>Sedang dalam Bahaya Langsung?</CardTitle>
                <CardDescription className="text-[#7F1D1D]">
                  Jika kamu atau temanmu menghadapi ancaman fisik segera, segera
                  cari tempat aman dan hubungi layanan darurat berikut:
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-xl border border-[#FECACA] bg-white px-4 py-3 text-sm shadow-2xs">
              <span className="font-medium">SAPA 129 (KemenPPPA)</span>
              <span className="font-bold text-[#DC2626]">129</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#FECACA] bg-white px-4 py-3 text-sm shadow-2xs">
              <span className="font-medium">Layanan Darurat Polisi</span>
              <span className="font-bold text-[#DC2626]">110</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#FDE68A] bg-white px-4 py-3 text-sm shadow-2xs">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                <span>WhatsApp SAPA</span>
              </span>
              <span className="font-bold text-[#B45309]">08111-129-129</span>
            </div>
          </CardContent>
        </Card>

        <footer className="flex flex-col justify-between gap-2 border-t border-[#DCE6F5] pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center">
          <span>
            Rangkul — Ruang Aman dan Peduli Siswa • SMK TJP Tuban (SMK Taruna Jaya Prawira Tuban).
          </span>
          <Link
            href="/login"
            className="font-semibold text-[#2563EB] hover:underline"
          >
            Masuk dengan akun sekolah →
          </Link>
        </footer>
      </main>
    </div>
  );
}
