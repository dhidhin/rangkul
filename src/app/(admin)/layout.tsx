import { requireAuthenticatedPage } from "@/lib/auth/session";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuthenticatedPage(["admin"]);
  return <AdminShell adminName={user.fullName}>{children}</AdminShell>;
}
