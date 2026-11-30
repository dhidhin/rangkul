"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, LockKeyhole } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sanitizeRedirectPath } from "@/lib/auth/rbac";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const loginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

type LoginValues = z.infer<typeof loginSchema>;

interface LoginFormProps {
  nextPath?: string | null;
  initialError?: string | null;
}

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(
    initialError === "account_inactive"
      ? "Akun Anda belum aktif atau dinonaktifkan. Hubungi Admin sekolah."
      : null,
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setServerError("Email atau kata sandi tidak sesuai.");
        return;
      }

      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!meRes.ok) {
        setServerError(
          "Akun Anda tidak aktif atau belum memiliki profil Rangkul.",
        );
        await fetch("/api/auth/logout", { method: "POST" });
        return;
      }

      const meJson = (await meRes.json()) as {
        data: { homePath: string };
      };
      const destination = sanitizeRedirectPath(
        nextPath,
        meJson.data.homePath,
      );
      router.push(destination);
      router.refresh();
    } catch {
      setServerError(
        "Konfigurasi layanan autentikasi belum tersedia atau sedang gangguan.",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="email">Email Sekolah</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="nama@sekolah.sch.id"
          {...register("email")}
        />
        {errors.email ? (
          <p className="text-xs text-[#DC2626]">{errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Kata Sandi</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
          {...register("password")}
        />
        {errors.password ? (
          <p className="text-xs text-[#DC2626]">{errors.password.message}</p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        <LockKeyhole className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? "Memeriksa akun..." : "Masuk ke Rangkul"}</span>
      </Button>
    </form>
  );
}
