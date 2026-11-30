import { requireAuthenticatedPage } from "@/lib/auth/session";
import { CounselorShell } from "@/components/counselor/counselor-shell";

export default async function CounselorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuthenticatedPage(["counselor"]);
  return <CounselorShell counselorName={user.fullName}>{children}</CounselorShell>;
}
