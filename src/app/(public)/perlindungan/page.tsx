import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  Lock,
  PhoneCall,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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

export default function ProtectionInfoPage() {
  return (
    <div className="min-h-screen text-[#142B4A]">
      <PublicHeader />

      <main
        id="main-content"
        className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6"
      >
        {/* Gradient Banner + Anti-Bullying Visual */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F223D] via-[#142B4A] to-[#2563EB] p-6 text-white shadow-lg sm:p-8">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-[#EAF2FF]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pusat Edukasi Anti-Bullying &amp; Perlindungan Siswa</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Hak Kamu atas Lingkungan Sekolah yang Aman
              </h1>
              <p className="text-sm leading-relaxed text-[#E2E8F0]">
                Setiap siswa berhak belajar dan bertumbuh tanpa kekerasan fisik,
                verbal, sosial, seksual, maupun perundungan siber. Mengenali
                tanda perundungan adalah langkah awal memutus rantai kekerasan di
                sekolah.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  asChild
                  size="sm"
                  className="bg-white from-white to-white font-semibold text-[#142B4A] hover:bg-[#EAF2FF] hover:from-[#EAF2FF] hover:to-[#EAF2FF]"
                >
                  <Link href="/lapor">
                    <FilePlus2 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                    <span>Buat Laporan Anonim</span>
                  </Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-1.5 backdrop-blur-xs">
                <Image
                  src="/images/stop-bullying-awareness.png"
                  alt="Siswa bersolidaritas menolak perundungan di sekolah"
                  width={1200}
                  height={900}
                  className="h-auto w-full rounded-xl object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Conflict vs Bullying Comparison */}
        <section aria-labelledby="bullying-diff-heading" className="space-y-4">
          <div>
            <Badge variant="blue" className="mb-2">
              Memahami Perundungan secara Tepat
            </Badge>
            <h2
              id="bullying-diff-heading"
              className="text-xl font-bold text-[#142B4A]"
            >
              Beda Konflik Biasa vs Bullying
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-[#E2E8F0] bg-white">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                  <span>Konflik / Bercanda Biasa</span>
                </CardTitle>
                <CardDescription>
                  Ketidaksepakatan antar teman yang masih setara.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-[#475569]">
                <p>• Kedua pihak memiliki posisi/kekuatan yang seimbang.</p>
                <p>• Terjadi sesekali dan berhenti saat salah satu merasa tidak nyaman.</p>
                <p>• Masih ada rasa sesal dan keinginan berdamai.</p>
              </CardContent>
            </Card>

            <Card className="border-[#FECACA] bg-gradient-to-br from-white to-[#FEF2F2]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-[#991B1B]">
                  <ShieldAlert className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
                  <span>Perundungan (Bullying)</span>
                </CardTitle>
                <CardDescription className="text-[#7F1D1D]">
                  Pelanggaran keselamatan yang wajib ditangani sekolah.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-[#7F1D1D]">
                <p>• Disengaja untuk menyakiti, merendahkan, atau mengintimidasi.</p>
                <p>• Dilakukan berulang-ulang atau mengancam keberlanjutan.</p>
                <p>• Ada ketimpangan kuasa sehingga korban takut atau sulit membela diri.</p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Impact & Safe Action */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="overflow-hidden border-[#DDD6FE] bg-gradient-to-br from-white to-[#F5F3FF]">
            <div className="p-4 pb-0">
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
                <Image
                  src="/images/counseling-support.png"
                  alt="Sesi konseling empatik dan aman bersama Guru BK"
                  width={1200}
                  height={900}
                  className="h-48 w-full object-cover"
                />
              </div>
            </div>
            <CardHeader>
              <CardTitle className="text-base">
                Dampak Bullying &amp; Pentingnya Bercerita Dini
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-[#334155]">
              <p>
                Perundungan yang dibiarkan dapat memicu stres berat, gangguan
                tidur, rasa takut pergi ke sekolah, menurunnya prestasi belajar,
                hingga trauma jangka panjang.
              </p>
              <p>
                Bercerita kepada <strong>Guru BK</strong> atau orang dewasa
                terpercaya bukan tanda kelemahan — itu langkah berani untuk
                memulihkan keamananmu dan teman lainnya.
              </p>
            </CardContent>
          </Card>

          <Card className="overflow-hidden border-[#BFDBFE] bg-gradient-to-br from-white to-[#EFF6FF]">
            <div className="p-4 pb-0">
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
                <Image
                  src="/images/digital-safety.png"
                  alt="Perlindungan privasi dan bukti digital terhadap perundungan online"
                  width={1200}
                  height={900}
                  className="h-48 w-full object-cover"
                />
              </div>
            </div>
            <CardHeader>
              <CardTitle className="text-base">
                Cara Aman Menyimpan Bukti &amp; Melindungi Akun
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-[#334155]">
              <p>
                1. Ambil <em>screenshot</em> percakapan, profil pelaku, tanggal,
                dan URL sebelum pesan dihapus.
              </p>
              <p>
                2. Aktifkan privasi akun media sosial dan blokir kontak yang
                mengintimidasi.
              </p>
              <p>
                3. Lampirkan bukti ke Rangkul secara anonim atau lewat akun
                siswamu untuk ditinjau Guru BK.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Rights & Data Protection */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="border-t-4 border-t-[#16A36A]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-[#16A36A]" aria-hidden="true" />
                <span>Hak Pelapor &amp; Korban</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-[#334155]">
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                <span>Mendapatkan perlindungan kerahasiaan identitas dan pemulihan psikososial.</span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                <span>Memilih melapor secara anonim tanpa akun atau teridentifikasi.</span>
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                <span>Bebas dari intimidasi, ancaman balasan, maupun stigma dari pihak mana pun.</span>
              </p>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-[#2563EB]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                <span>Bagaimana Rangkul Melindungi Data?</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-[#334155]">
              <p>
                • <strong>Pemisahan Ketat:</strong> Laporan anonim tidak memiliki
                tautan ke NISN maupun profil siswa. Admin TI tidak dapat membaca
                isi laporan atau catatan konseling.
              </p>
              <p>
                • <strong>Pembersihan Metadata Bukti:</strong> Foto bukti yang
                diunggah dibersihkan informasi lokasi GPS/kamera (EXIF) secara
                otomatis sebelum disimpan.
              </p>
              <p>
                • <strong>Transparansi Anonimitas:</strong> Untuk keamanan ekstra,
                hindari memakai Wi-Fi/perangkat bersama yang diawasi dan jangan
                menulis detail unik yang langsung menunjuk dirimu bila ingin tetap anonim.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Legal Basis & School Flow */}
        <Card className="border-[#FDE68A] bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7]/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-[#D97706]" aria-hidden="true" />
              <span>Alur Penanganan Sekolah &amp; Payung Perlindungan</span>
            </CardTitle>
            <CardDescription className="text-[#78350F]">
              Penanganan berpedoman pada <strong>Permendikbudristek No. 46 Tahun 2023 (PPKSP)</strong>{" "}
              serta prinsip Perlindungan Anak. Laporan masuk ditinjau Guru BK,
              dinilai urgensinya (kasus kritis mendapat respons prioritas
              maksimal 15 menit), didampingi konseling rahasia bila diperlukan,
              hingga tuntas dan dipantau berkala.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xs font-medium text-[#92400E]">
            <Scale className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>Identitas korban dan pelapor wajib dilindungi pada setiap tahapan penanganan.</span>
          </CardContent>
        </Card>

        <Card className="border-[#FECACA] bg-gradient-to-r from-[#FEF2F2] to-[#FFFBEB]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PhoneCall className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
              <span>Kontak Bantuan Darurat</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-[#142B4A]">
              <p>
                <strong>SAPA 129 KemenPPPA:</strong> Hubungi <strong>129</strong>{" "}
                atau WhatsApp <strong>08111-129-129</strong>
              </p>
              <p>
                <strong>Darurat Kepolisian:</strong> Hubungi <strong>110</strong>
              </p>
            </div>
            <Button asChild>
              <Link href="/lapor">Buat Laporan Sekarang</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
