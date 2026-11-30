import { describe, expect, it } from "vitest";
import {
  canTransitionStatus,
  requiresTransitionReason,
  resolveEffectiveUrgency,
  SLA_FIRST_RESPONSE_MINUTES,
  validateStatusTransition,
} from "@/lib/workflows/case-state-machine";

describe("case-state-machine", () => {
  it("allows valid workflow transitions and blocks invalid shortcuts", () => {
    expect(canTransitionStatus("submitted", "reviewing")).toBe(true);
    expect(canTransitionStatus("submitted", "accepted")).toBe(true);
    expect(canTransitionStatus("reviewing", "in_progress")).toBe(true);
    expect(canTransitionStatus("in_progress", "resolved")).toBe(true);
    expect(canTransitionStatus("resolved", "closed")).toBe(true);

    // Invalid shortcuts
    expect(canTransitionStatus("submitted", "closed")).toBe(false);
    expect(canTransitionStatus("submitted", "resolved")).toBe(false);
    expect(canTransitionStatus("closed", "resolved")).toBe(false);
  });

  it("enforces transition reasons for rejected, closed, and reopen transitions", () => {
    expect(requiresTransitionReason("reviewing", "rejected")).toBe(true);
    expect(requiresTransitionReason("resolved", "closed")).toBe(true);
    expect(requiresTransitionReason("closed", "in_progress")).toBe(true);
    expect(requiresTransitionReason("submitted", "reviewing")).toBe(false);

    expect(
      validateStatusTransition({
        from: "reviewing",
        to: "rejected",
        reason: "ok",
      }),
    ).toEqual({
      ok: false,
      code: "TRANSITION_REASON_REQUIRED",
      message: "Perubahan status ini wajib disertai alasan minimal 5 karakter.",
    });

    expect(
      validateStatusTransition({
        from: "reviewing",
        to: "rejected",
        reason: "Laporan duplikat dengan kasus RNK-202611-ABC234.",
      }),
    ).toEqual({ ok: true });

    expect(
      validateStatusTransition({
        from: "submitted",
        to: "submitted",
      }),
    ).toMatchObject({ ok: false, code: "SAME_STATUS" });
  });

  it("escalates emergency reports to critical urgency with 15-minute SLA", () => {
    expect(resolveEffectiveUrgency("low", true)).toBe("critical");
    expect(resolveEffectiveUrgency("medium", false)).toBe("medium");
    expect(SLA_FIRST_RESPONSE_MINUTES.critical).toBe(15);
  });
});
