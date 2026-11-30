import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ReportStatus, UrgencyLevel } from "@/types/domain";

const STATUS_CONFIG: Record<
  ReportStatus,
  { label: string; variant: BadgeProps["variant"] }
> = {
  submitted: { label: "Terkirim", variant: "blue" },
  reviewing: { label: "Ditinjau", variant: "blue" },
  accepted: { label: "Diterima", variant: "blue" },
  in_progress: { label: "Ditangani", variant: "warning" },
  follow_up: { label: "Tindak Lanjut", variant: "warning" },
  resolved: { label: "Selesai", variant: "success" },
  closed: { label: "Ditutup", variant: "neutral" },
  rejected: { label: "Ditolak", variant: "critical" },
};

const URGENCY_CONFIG: Record<
  UrgencyLevel,
  { label: string; variant: BadgeProps["variant"] }
> = {
  low: { label: "Rendah", variant: "neutral" },
  medium: { label: "Sedang", variant: "blue" },
  high: { label: "Tinggi", variant: "warning" },
  critical: { label: "Kritis", variant: "critical" },
};

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const cfg = STATUS_CONFIG[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const cfg = URGENCY_CONFIG[urgency];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
