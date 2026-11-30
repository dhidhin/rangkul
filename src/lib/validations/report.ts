import { z } from "zod";
import { PARTY_ROLES } from "@/types/domain";

export const reportPartyInputSchema = z.object({
  party_role: z.enum(PARTY_ROLES),
  name: z
    .string()
    .trim()
    .min(2, "Nama pihak terkait minimal 2 karakter.")
    .max(150, "Nama pihak terkait maksimal 150 karakter."),
  class_or_relation: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createReportInputSchema = z.object({
  category_id: z.string().uuid("Pilih kategori pengaduan yang valid."),
  reported_class_id: z
    .string()
    .uuid("ID kelas tidak valid.")
    .nullable()
    .optional(),
  title: z
    .string()
    .trim()
    .min(5, "Ringkasan kejadian minimal 5 karakter.")
    .max(160, "Ringkasan kejadian maksimal 160 karakter."),
  chronology: z
    .string()
    .trim()
    .min(20, "Kronologi kejadian minimal 20 karakter.")
    .max(5000, "Kronologi kejadian maksimal 5000 karakter."),
  location: z
    .string()
    .trim()
    .min(2, "Lokasi kejadian minimal 2 karakter.")
    .max(200, "Lokasi kejadian maksimal 200 karakter."),
  incident_at: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Tanggal dan waktu kejadian tidak valid.",
    })
    .refine(
      (val) => Date.parse(val) <= Date.now() + 24 * 60 * 60 * 1000,
      "Waktu kejadian tidak boleh di masa depan.",
    ),
  is_emergency: z.boolean().default(false),
  parties: z
    .array(reportPartyInputSchema)
    .max(10, "Maksimal 10 pihak terkait per laporan.")
    .default([]),
  consent_granted: z
    .boolean()
    .refine(
      (val) => val === true,
      "Anda wajib menyetujui kebijakan privasi pemrosesan laporan.",
    ),
});

export const REPORT_NUMBER_REGEX = /^RNK-[0-9]{6}-[A-HJ-NP-Z2-9]{6}$/;

export const anonymousSessionLoginSchema = z.object({
  report_number: z
    .string()
    .trim()
    .toUpperCase()
    .regex(REPORT_NUMBER_REGEX, "Format nomor laporan tidak valid."),
  access_token: z
    .string()
    .trim()
    .min(20, "Token akses tidak valid.")
    .max(256, "Token akses terlalu panjang."),
});

export const anonymousRecoverSchema = z.object({
  report_number: z
    .string()
    .trim()
    .toUpperCase()
    .regex(REPORT_NUMBER_REGEX, "Format nomor laporan tidak valid."),
  recovery_code: z
    .string()
    .trim()
    .min(16, "Kode pemulihan tidak valid.")
    .max(80, "Kode pemulihan terlalu panjang."),
});

export const sendCaseMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Pesan tidak boleh kosong.")
    .max(2000, "Pesan maksimal 2000 karakter."),
});
