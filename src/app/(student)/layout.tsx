import Image from "next/image";
import Link from "next/link";
import { requireAuthenticatedPage } from "@/lib/auth/session";
import { QuickExitButton } from "@/components/shared/quick-exit-button";
import { SignOutButton } from "@/components/shared/sign-out-button";
import {
  StudentBottomNav,
  StudentTopNav,
} from "@/components/student/student-nav";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuthenticatedPage(["student"]);

  return (
    <div className="min-h-screen bg-[#F3F7FD] pb-20 text-[#142B4A] md:pb-8">
      <header className="sticky top-0 z-30 border-t-4 border-t-[#2563EB] border-b border-[#DCE6F5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/student" className="flex items-center gap-2.5">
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
              <p className="text-sm font-bold text-[#142B4A]">
                Rangkul Siswa • SMK TJP Tuban
              </p>
              <p className="text-xs text-[#475569]">{user.fullName}</p>
            </div>
          </Link>

          <StudentTopNav />

          <div className="flex items-center gap-2">
            <QuickExitButton />
            <SignOutButton variant="ghost" />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-5xl px-4 py-6 sm:px-6"
      >
        {children}
      </main>
      <StudentBottomNav />
    </div>
  );
}
