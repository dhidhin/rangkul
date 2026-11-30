import { describe, expect, it } from "vitest";
import {
  assertNoSensitiveLeakage,
  buildRedactedWhatsappMessage,
  calculateOutboxBackoffSeconds,
  shouldMarkDeadLetter,
} from "@/lib/wablas/redaction";

describe("wablas-redaction", () => {
  it("builds redacted non-PII messages for all 5 notification events", () => {
    const events = [
      buildRedactedWhatsappMessage({
        eventType: "new_report",
        reportNumber: "RNK-202611-A7K9M2",
        categoryName: "Perundungan Verbal",
        urgency: "high",
      }),
      buildRedactedWhatsappMessage({
        eventType: "critical_report",
        reportNumber: "RNK-202611-Z9Q4P3",
        categoryName: "Kekerasan Fisik",
      }),
      buildRedactedWhatsappMessage({
        eventType: "new_student_message",
        reportNumber: "RNK-202611-A7K9M2",
      }),
      buildRedactedWhatsappMessage({
        eventType: "counseling_scheduled",
        sessionDateLabel: "Selasa, 1 Des 2026 pukul 10.00 WIB",
        modeLabel: "Tatap Muka",
      }),
      buildRedactedWhatsappMessage({
        eventType: "follow_up_due",
        reportNumber: "RNK-202611-A7K9M2",
      }),
    ];

    for (const message of events) {
      expect(() =>
        assertNoSensitiveLeakage(message, [
          "Budi Santoso",
          "X-IPA-2",
          "dipukul di belakang kantin",
        ]),
      ).not.toThrow();
    }
  });

  it("rejects messages containing signed URLs, emails, or forbidden PII snippets", () => {
    expect(() =>
      assertNoSensitiveLeakage(
        "Lihat bukti di https://x.supabase.co/storage/v1/object/sign/report-evidence/1.jpg?token=abc",
      ),
    ).toThrow();

    expect(() =>
      assertNoSensitiveLeakage("Pelapor Budi Santoso melapor", ["Budi Santoso"]),
    ).toThrow();
  });

  it("calculates exponential backoff (60s..960s) and dead-letter threshold", () => {
    expect(calculateOutboxBackoffSeconds(1)).toBe(60);
    expect(calculateOutboxBackoffSeconds(2)).toBe(120);
    expect(calculateOutboxBackoffSeconds(3)).toBe(240);
    expect(calculateOutboxBackoffSeconds(4)).toBe(480);
    expect(calculateOutboxBackoffSeconds(5)).toBe(960);
    expect(calculateOutboxBackoffSeconds(6)).toBe(960);

    expect(shouldMarkDeadLetter(4, 5)).toBe(false);
    expect(shouldMarkDeadLetter(5, 5)).toBe(true);
  });
});
