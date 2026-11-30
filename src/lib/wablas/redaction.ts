import type { NotificationEventType, UrgencyLevel } from "@/types/domain";

export type RedactedWhatsappEvent =
  | {
      eventType: "new_report";
      reportNumber: string;
      categoryName: string;
      urgency: UrgencyLevel;
    }
  | {
      eventType: "critical_report";
      reportNumber: string;
      categoryName: string;
    }
  | {
      eventType: "new_student_message";
      reportNumber: string;
    }
  | {
      eventType: "counseling_scheduled";
      sessionDateLabel: string;
      modeLabel: string;
    }
  | {
      eventType: "follow_up_due";
      reportNumber: string;
    };

const URGENCY_LABEL: Record<UrgencyLevel, string> = {
  low: "Rendah",
  medium: "Sedang",
  high: "Tinggi",
  critical: "KRITIS",
};

const BASE_OUTBOX_BACKOFF_SECONDS = 60;
const MAX_OUTBOX_BACKOFF_SECONDS = 960;

/**
 * Builds strict non-PII WhatsApp notifications for Wablas API v2.
 * Never includes victim names, perpetrator names, chronology, or evidence links.
 */
export function buildRedactedWhatsappMessage(
  event: RedactedWhatsappEvent,
): string {
  switch (event.eventType) {
    case "new_report":
      return `[Rangkul] Laporan baru ${event.reportNumber} kategori ${event.categoryName} (Urgensi: ${URGENCY_LABEL[event.urgency]}) menunggu peninjauan di Workspace Guru BK.`;
    case "critical_report":
      return `[Rangkul - PERINGATAN KRITIS] Laporan darurat ${event.reportNumber} kategori ${event.categoryName} membutuhkan respons segera (maks 15 menit). Buka Workspace Guru BK sekarang.`;
    case "new_student_message":
      return `[Rangkul] Terdapat pesan baru dari pelapor pada kasus ${event.reportNumber}. Silakan buka Workspace Guru BK untuk membalas secara aman.`;
    case "counseling_scheduled":
      return `[Rangkul] Jadwal konseling (${event.modeLabel}) telah ditetapkan untuk ${event.sessionDateLabel}. Silakan cek detail jadwal di portal Rangkul.`;
    case "follow_up_due":
      return `[Rangkul] Pengingat tindak lanjut kasus ${event.reportNumber} telah memasuki tenggat waktu. Silakan perbarui status penanganan di Workspace Guru BK.`;
  }
}

export function assertNoSensitiveLeakage(
  message: string,
  forbiddenSnippets: readonly string[] = [],
): void {
  const lower = message.toLowerCase();
  if (
    lower.includes("storage/v1/object/sign") ||
    lower.includes("token=") ||
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(message)
  ) {
    throw new Error(
      "Pesan WhatsApp terdeteksi mengandung URL bukti atau data identifikasi.",
    );
  }

  for (const snippet of forbiddenSnippets) {
    const clean = snippet.trim();
    if (clean.length >= 3 && lower.includes(clean.toLowerCase())) {
      throw new Error(
        "Pesan WhatsApp terdeteksi mengandung potongan PII atau kronologi terlarang.",
      );
    }
  }
}

/**
 * Computes exponential backoff: 60s, 120s, 240s, 480s, 960s (+ optional 0..15% jitter).
 */
export function calculateOutboxBackoffSeconds(
  attemptNumber: number,
  jitterFactor: number = 0,
): number {
  const normalizedAttempt = Math.max(1, Math.floor(attemptNumber));
  const clampedJitter = Math.min(Math.max(jitterFactor, 0), 0.15);
  const baseDelay = Math.min(
    BASE_OUTBOX_BACKOFF_SECONDS * 2 ** (normalizedAttempt - 1),
    MAX_OUTBOX_BACKOFF_SECONDS,
  );
  return Math.round(baseDelay * (1 + clampedJitter));
}

export function shouldMarkDeadLetter(
  attemptCount: number,
  maxAttempts: number = 5,
): boolean {
  return attemptCount >= maxAttempts;
}

export function isEmergencyNotificationEvent(
  eventType: NotificationEventType,
): boolean {
  return eventType === "critical_report";
}
