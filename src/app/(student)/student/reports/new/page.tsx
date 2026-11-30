import { IdentifiedReportForm } from "@/components/student/identified-report-form";

export default function NewStudentReportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
          Buat Pengaduan Siswa
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Laporkan kejadian yang kamu alami atau ketahui agar segera mendapat
          pendampingan dari Guru BK.
        </p>
      </div>
      <IdentifiedReportForm />
    </div>
  );
}
