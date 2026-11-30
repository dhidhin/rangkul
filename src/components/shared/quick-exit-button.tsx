"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getQuickExitUrl } from "@/lib/public-env";

interface QuickExitButtonProps {
  className?: string;
}

export function QuickExitButton({ className }: QuickExitButtonProps) {
  function handleQuickExit() {
    const safeUrl = getQuickExitUrl();
    window.location.replace(safeUrl);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleQuickExit}
      className={className}
      aria-label="Keluar cepat ke halaman aman"
      title="Tutup tampilan ini dan buka halaman netral"
    >
      <LogOut className="h-4 w-4 text-[#142B4A]" aria-hidden="true" />
      <span>Keluar Cepat</span>
    </Button>
  );
}
