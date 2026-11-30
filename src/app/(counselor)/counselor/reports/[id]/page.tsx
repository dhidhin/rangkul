import { CounselorCaseDetail } from "@/components/counselor/counselor-case-detail";

export default async function CounselorCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CounselorCaseDetail reportId={id} />;
}
