import { describe, expect, it } from "vitest";
import {
  anonymousRecoverSchema,
  anonymousSessionLoginSchema,
  createReportInputSchema,
  sendCaseMessageSchema,
} from "@/lib/validations/report";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("anonymous report and message validations", () => {
  it("accepts valid anonymous report input and rejects missing consent or short chronology", () => {
    const valid = createReportInputSchema.safeParse({
      category_id: VALID_UUID,
      title: "Ejekan berulang di kelas",
      chronology:
        "Sejak minggu lalu saya sering diejek dan tas saya disembunyikan setiap jam istirahat.",
      location: "Ruang Kelas X IPA 1",
      incident_at: new Date(Date.now() - 3600_000).toISOString(),
      is_emergency: false,
      parties: [
        {
          party_role: "witness",
          name: "Teman sebangku",
          class_or_relation: "Teman sekelas",
        },
      ],
      consent_granted: true,
    });
    expect(valid.success).toBe(true);

    const noConsent = createReportInputSchema.safeParse({
      category_id: VALID_UUID,
      title: "Ejekan berulang di kelas",
      chronology:
        "Kronologi cukup panjang lebih dari dua puluh karakter.",
      location: "Kantin",
      incident_at: new Date().toISOString(),
      consent_granted: false,
    });
    expect(noConsent.success).toBe(false);

    const futureDate = createReportInputSchema.safeParse({
      category_id: VALID_UUID,
      title: "Laporan masa depan",
      chronology:
        "Kronologi cukup panjang lebih dari dua puluh karakter.",
      location: "Kantin",
      incident_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      consent_granted: true,
    });
    expect(futureDate.success).toBe(false);
  });

  it("validates anonymous login, recovery, and chat message schemas", () => {
    const login = anonymousSessionLoginSchema.parse({
      report_number: "rnk-202611-a7k9m2",
      access_token: "a".repeat(32),
    });
    expect(login.report_number).toBe("RNK-202611-A7K9M2");

    expect(() =>
      anonymousSessionLoginSchema.parse({
        report_number: "INVALID-123",
        access_token: "a".repeat(32),
      }),
    ).toThrow();

    expect(
      anonymousRecoverSchema.safeParse({
        report_number: "RNK-202611-A7K9M2",
        recovery_code: "ABCDEF12-ABCDEF12-ABCDEF12-ABCDEF12",
      }).success,
    ).toBe(true);

    expect(sendCaseMessageSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(
      sendCaseMessageSchema.safeParse({ body: "Halo Bu/Pak BK" }).success,
    ).toBe(true);
  });
});
