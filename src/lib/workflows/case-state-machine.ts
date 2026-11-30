import type { ReportStatus, UrgencyLevel } from "@/types/domain";

export const CASE_STATUS_TRANSITIONS: Readonly<
  Record<ReportStatus, readonly ReportStatus[]>
> = {
  submitted: ["reviewing", "accepted", "rejected"],
  reviewing: ["accepted", "in_progress", "rejected"],
  accepted: ["in_progress", "follow_up", "rejected"],
  in_progress: ["follow_up", "resolved"],
  follow_up: ["in_progress", "resolved", "closed"],
  resolved: ["closed", "follow_up"],
  closed: ["in_progress"],
  rejected: ["reviewing"],
};

export const SLA_FIRST_RESPONSE_MINUTES: Readonly<Record<UrgencyLevel, number>> =
  {
    low: 48 * 60,
    medium: 24 * 60,
    high: 4 * 60,
    critical: 15,
  };

export function canTransitionStatus(
  from: ReportStatus,
  to: ReportStatus,
): boolean {
  return CASE_STATUS_TRANSITIONS[from].includes(to);
}

export function requiresTransitionReason(
  from: ReportStatus,
  to: ReportStatus,
): boolean {
  return (
    to === "rejected" ||
    to === "closed" ||
    from === "closed" ||
    from === "rejected"
  );
}

export function validateStatusTransition(input: {
  from: ReportStatus;
  to: ReportStatus;
  reason?: string | null;
}): { ok: true } | { ok: false; code: string; message: string } {
  if (input.from === input.to) {
    return {
      ok: false,
      code: "SAME_STATUS",
      message: "Status baru harus berbeda dari status saat ini.",
    };
  }

  if (!canTransitionStatus(input.from, input.to)) {
    return {
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Transisi status dari '${input.from}' ke '${input.to}' tidak diizinkan.`,
    };
  }

  if (requiresTransitionReason(input.from, input.to)) {
    const trimmed = input.reason?.trim() ?? "";
    if (trimmed.length < 5) {
      return {
        ok: false,
        code: "TRANSITION_REASON_REQUIRED",
        message:
          "Perubahan status ini wajib disertai alasan minimal 5 karakter.",
      };
    }
  }

  return { ok: true };
}

/**
 * Ensures any emergency report is always escalated to 'critical' urgency.
 */
export function resolveEffectiveUrgency(
  urgency: UrgencyLevel,
  isEmergency: boolean,
): UrgencyLevel {
  return isEmergency ? "critical" : urgency;
}
