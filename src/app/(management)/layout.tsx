import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { requireAuthenticatedPage } from "@/lib/auth/session";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { Badge } from "@/components/ui/badge";

export default async function ManagementLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuthenticatedPage(["management"]);

  return (
    <div className="min-h-screen bg-[#F3F7FD] text-[#142B4A]">
      <header className="border-b border-[#1E3A8A]/20 bg-gradient-to-r from-[#0F223D] via-[#142B4A] to-[#1E40AF] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 shadow-sm">
              <Image
                src="/images/logo-smk-tjp-tuban.png"
                alt="Logo SMK TJP Tuban"
                width={40}
                height={40}
                className="h-9 w-9 object-contain"
              />
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                Dashboard Manajemen • SMK TJP Tuban
              </p>
              <p className="text-xs text-[#BFDBFE]">{user.fullName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Badge
              variant="blue"
              className="hidden gap-1 border-white/25 bg-white/15 text-white sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Statistik Agregat • k-Anonymity Aktif</span>
            </Badge>
            <SignOutButton
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20"
            />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto max-w-6xl px-4 py-6 sm:px-6"
      >
        {children}
      </main>
    </div>
  );
}
