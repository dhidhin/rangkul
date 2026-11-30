import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  requestId?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Terjadi kendala sementara",
  message = "Kami belum dapat memuat informasi ini sekarang. Data kamu tetap aman — silakan coba beberapa saat lagi.",
  requestId,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 px-6 py-10 text-center"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#DC2626] shadow-xs">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[#142B4A]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#475569]">
        {message}
      </p>
      {requestId ? (
        <p className="mt-2 font-mono text-xs text-[#64748B]">
          Kode Referensi: {requestId}
        </p>
      ) : null}
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-4"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Coba Lagi</span>
        </Button>
      ) : null}
    </div>
  );
}
