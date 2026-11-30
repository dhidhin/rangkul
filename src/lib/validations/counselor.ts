import { z } from "zod";
import {
  COUNSELING_MODES,
  REPORT_STATUSES,
  SESSION_STATUSES,
  URGENCY_LEVELS,
} from "@/types/domain";

export const updateReportStatusSchema = z.object({
  to_status: z.enum(REPORT_STATUSES),
  reason: z.string().trim().max(1000).nullable().optional(),
  resolution_summary: z.string().trim().max(3000).nullable().optional(),
  follow_up_due_at: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Tanggal tindak lanjut tidak valid.",
    })
    .nullable()
    .optional(),
});

export const updateReportUrgencySchema = z.object({
  urgency: z.enum(URGENCY_LEVELS),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan perubahan urgensi minimal 5 karakter.")
    .max(500, "Alasan maksimal 500 karakter."),
});

export const assignCaseSchema = z.object({
  counselor_teacher_id: z.string().uuid("Pilih Guru BK yang valid."),
  is_primary: z.boolean().default(true),
});

export const createCaseNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Catatan penanganan minimal 3 karakter.")
    .max(4000, "Catatan penanganan maksimal 4000 karakter."),
});

export const revokeAnonymousTokenSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Alasan pencabutan token minimal 5 karakter.")
    .max(500, "Alasan maksimal 500 karakter."),
});

export const createCounselingSessionSchema = z
  .object({
    student_id: z.string().uuid("Pilih siswa yang valid."),
    report_id: z.string().uuid("ID laporan tidak valid.").nullable().optional(),
    mode: z.enum(COUNSELING_MODES),
    scheduled_start_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Waktu mulai sesi tidak valid.",
      }),
    scheduled_end_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), {
        message: "Waktu selesai sesi tidak valid.",
      }),
    location_or_link: z
      .string()
      .trim()
      .min(3, "Lokasi atau tautan sesi minimal 3 karakter.")
      .max(500, "Lokasi atau tautan maksimal 500 karakter."),
    topic: z.string().trim().max(500).nullable().optional(),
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
          message: "Durasi sesi harus antara 15 hingga 180 menit.",
        });
      }
    }
  });

export const updateCounselingSessionSchema = z
  .object({
    status: z.enum(SESSION_STATUSES).optional(),
    mode: z.enum(COUNSELING_MODES).optional(),
    scheduled_start_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), "Waktu mulai tidak valid.")
      .optional(),
    scheduled_end_at: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), "Waktu selesai tidak valid.")
      .optional(),
    location_or_link: z.string().trim().min(3).max(500).optional(),
    topic: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "Minimal satu field sesi harus diperbarui.",
  );

export const upsertCounselingRecordSchema = z.object({
  assessment: z
    .string()
    .trim()
    .min(10, "Asesmen konseling minimal 10 karakter.")
    .max(5000, "Asesmen maksimal 5000 karakter."),
  summary: z
    .string()
    .trim()
    .min(10, "Ringkasan sesi konseling minimal 10 karakter.")
    .max(5000, "Ringkasan maksimal 5000 karakter."),
  follow_up_plan: z.string().trim().max(3000).nullable().optional(),
  risk_level: z.enum(URGENCY_LEVELS).default("low"),
});
