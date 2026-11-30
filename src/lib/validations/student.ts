import { z } from "zod";
import { phoneE164Schema } from "@/lib/validations/admin";
import { createReportInputSchema } from "@/lib/validations/report";
import { COUNSELING_MODES } from "@/types/domain";

export const createIdentifiedReportSchema = createReportInputSchema.extend({
  reporter_contact: phoneE164Schema.nullable().optional(),
});

export const requestCounselingSessionSchema = z
  .object({
    counselor_teacher_id: z.string().uuid("Pilih Guru BK yang valid."),
    report_id: z.string().uuid("ID laporan tidak valid.").nullable().optional(),
    mode: z.enum(COUNSELING_MODES),
    scheduled_start_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Waktu mulai sesi konseling tidak valid.",
      })
      .refine(
        (v) => Date.parse(v) >= Date.now() - 60_000,
        "Jadwal konseling tidak boleh di masa lalu.",
      ),
    scheduled_end_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Waktu selesai sesi konseling tidak valid.",
      }),
    topic: z
      .string()
      .trim()
      .max(500, "Topik konseling maksimal 500 karakter.")
      .nullable()
      .optional(),
    consent_granted: z
      .boolean()
      .refine(
        (v) => v === true,
        "Anda wajib menyetujui kebijakan kerahasiaan layanan konseling.",
      ),
  })
  .superRefine((data, ctx) => {
    const startMs = Date.parse(data.scheduled_start_at);
    const endMs = Date.parse(data.scheduled_end_at);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      const diffMinutes = (endMs - startMs) / 60_000;
      if (diffMinutes < 15 || diffMinutes > 180) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["scheduled_end_at"],
          message: "Durasi sesi konseling harus antara 15 hingga 180 menit.",
        });
      }
    }
  });
