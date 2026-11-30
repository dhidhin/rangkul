"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SignOutButtonProps {
  className?: string;
  variant?: "outline" | "ghost" | "secondary";
}

export function SignOutButton({
  className,
  variant = "outline",
}: SignOutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      disabled={loading}
      onClick={handleSignOut}
      className={className}
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      <span>{loading ? "Keluar..." : "Keluar Akun"}</span>
    </Button>
  );
}
