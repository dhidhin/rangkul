import { StudentReportDetail } from "@/components/student/student-report-detail";

export default async function StudentReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudentReportDetail reportId={id} />;
}
