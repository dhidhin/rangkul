import Link from "next/link";
import {
  FileText,
  FolderTree,
  GraduationCap,
  Lock,
  School,
  Settings,
  UserCog,
  Users,
} from "lucide-react";
import { getCurrentUserWithClient } from "@/lib/auth/session";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function AdminDashboardPage() {
  const { supabase } = await getCurrentUserWithClient();

  let counts = {
    classes: 0,
    students: 0,
    teachers: 0,
    categories: 0,
    users: 0,
  };

  let recentAudits: Array<{
    id: string;
    action: string;
    resource_type: string;
    created_at: string;
  }> = [];

  if (supabase) {
    const [cls, stu, tch, cat, usr, logs] = await Promise.all([
      supabase.from("classes").select("id", { count: "exact", head: true }),
      supabase.from("students").select("id", { count: "exact", head: true }),
      supabase.from("teachers").select("id", { count: "exact", head: true }),
      supabase.from("categories").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase
        .from("audit_logs")
        .select("id, action, resource_type, created_at")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    counts = {
      classes: cls.count ?? 0,
      students: stu.count ?? 0,
      teachers: tch.count ?? 0,
      categories: cat.count ?? 0,
      users: usr.count ?? 0,
    };
    recentAudits = (logs.data ?? []) as typeof recentAudits;
  }

  const cards = [
    {
      href: "/admin/classes",
      title: "Kelas",
      value: counts.classes,
      icon: School,
    },
    {
      href: "/admin/students",
      title: "Siswa",
      value: counts.students,
      icon: GraduationCap,
    },
    {
      href: "/admin/teachers",
      title: "Guru & BK",
      value: counts.teachers,
      icon: Users,
    },
    {
      href: "/admin/categories",
      title: "Kategori",
      value: counts.categories,
      icon: FolderTree,
    },
    {
      href: "/admin/users",
      title: "Akun Pengguna",
      value: counts.users,
      icon: UserCog,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#142B4A]">
          Konsol Administrasi Teknis
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Kelola master data sekolah, akun pengguna, konfigurasi sistem, dan
          audit log teknis.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#EAF2FF] p-4 text-sm text-[#142B4A]">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" aria-hidden="true" />
        <div>
          <p className="font-semibold">Isolasi Privasi Kasus Aktif</p>
          <p className="text-xs leading-relaxed text-[#334155]">
            Sesuai arsitektur keamanan Rangkul dan RLS database, role Admin tidak
            memiliki akses baca terhadap laporan siswa, identitas pelapor,
            lampiran bukti, percakapan, maupun catatan konseling.
          </p>
        </div>
      </div>

      <section
        aria-label="Ringkasan Master Data"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}>
              <Card className="transition-shadow hover:shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardDescription>{item.title}</CardDescription>
                    <Icon className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-2xl">{item.value}</CardTitle>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              <span>Aktivitas Audit Teknis Terbaru</span>
            </CardTitle>
            <CardDescription>
              5 catatan terakhir dari tabel append-only audit_logs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentAudits.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                Belum ada catatan audit teknis.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0] text-sm">
                {recentAudits.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium text-[#142B4A]">{log.action}</p>
                      <p className="text-xs text-[#64748B]">
                        Resource: {log.resource_type}
                      </p>
                    </div>
                    <Badge variant="neutral">
                      {new Date(log.created_at).toLocaleString("id-ID")}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              <span>Pintasan Konfigurasi</span>
            </CardTitle>
            <CardDescription>
              Pengaturan operasional Wablas, SLA darurat, dan masa berlaku token
              anonim.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link
              href="/admin/settings"
              className="rounded-lg bg-[#EAF2FF] px-3.5 py-2 text-sm font-medium text-[#142B4A] hover:bg-[#DCE9FF]"
            >
              Buka Pengaturan Wablas &amp; Sistem
            </Link>
            <Link
              href="/admin/audit-logs"
              className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#142B4A] hover:bg-[#F8FAFC]"
            >
              Lihat Audit &amp; Log Notifikasi
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
