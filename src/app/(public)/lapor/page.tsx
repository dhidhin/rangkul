import { Lock, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/shared/public-header";
import { AnonymousReportWizard } from "@/components/anonymous/anonymous-report-wizard";

export default function AnonymousReportPage() {
  return (
    <div className="min-h-screen text-[#142B4A]">
      <PublicHeader />
      <main
        id="main-content"
        className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6"
      >
        <div className="rounded-2xl bg-gradient-to-r from-[#0F223D] via-[#142B4A] to-[#2563EB] p-6 text-white shadow-md">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-[#EAF2FF]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saluran Pengaduan Rahasia • Tanpa Akun</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Buat Pengaduan Anonim
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#E2E8F0]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
            <span>
              Sampaikan kejadian secara rahasia tanpa perlu login akun sekolah.
            </span>
          </p>
        </div>
        <AnonymousReportWizard />
      </main>
    </div>
  );
}
