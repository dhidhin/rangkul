import { z } from "zod";
import { URGENCY_LEVELS, USER_ROLES } from "@/types/domain";

export const uuidParamSchema = z.string().uuid("ID tidak valid.");

export const phoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+[1-9][0-9]{7,14}$/, "Format nomor harus E.164 (contoh: +6281234567890).");

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional().default(""),
});

export const createClassSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode kelas minimal 2 karakter.")
    .max(32, "Kode kelas maksimal 32 karakter.")
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(2, "Nama kelas minimal 2 karakter.")
    .max(100, "Nama kelas maksimal 100 karakter."),
  grade_level: z.coerce
    .number()
    .int()
    .min(1, "Tingkat kelas antara 1 sampai 12.")
    .max(12, "Tingkat kelas antara 1 sampai 12."),
  academic_year: z
    .string()
    .trim()
    .regex(/^[0-9]{4}\/[0-9]{4}$/, "Format tahun ajaran harus YYYY/YYYY (contoh: 2026/2027)."),
  is_active: z.boolean().default(true),
});

export const updateClassSchema = createClassSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Minimal satu field harus diperbarui.",
);

export const createStudentSchema = z.object({
  nisn: z
    .string()
    .trim()
    .min(6, "NISN minimal 6 karakter.")
    .max(20, "NISN maksimal 20 karakter.")
    .regex(/^[0-9A-Za-z-]+$/, "NISN hanya boleh berisi huruf, angka, atau tanda hubung."),
  class_id: z.string().uuid("Pilih kelas yang valid."),
  profile_id: z.string().uuid("ID profil tidak valid.").nullable().optional(),
  guardian_phone: phoneE164Schema.nullable().optional(),
  is_active: z.boolean().default(true),
});

export const updateStudentSchema = createStudentSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Minimal satu field harus diperbarui.",
);

export const createTeacherSchema = z.object({
  profile_id: z.string().uuid("Pilih akun profil guru yang valid."),
  nip: z
    .string()
    .trim()
    .min(6, "NIP minimal 6 karakter.")
    .max(30, "NIP maksimal 30 karakter.")
    .nullable()
    .optional(),
  specialization: z.string().trim().max(120).nullable().optional(),
  whatsapp_phone_e164: phoneE164Schema.nullable().optional(),
  is_counselor: z.boolean().default(false),
  is_on_duty: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const updateTeacherSchema = createTeacherSchema
  .omit({ profile_id: true })
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Minimal satu field harus diperbarui.",
  );

export const createCategorySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "Slug minimal 2 karakter.")
    .max(60, "Slug maksimal 60 karakter.")
    .regex(/^[a-z0-9-]+$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung."),
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(100, "Nama kategori maksimal 100 karakter."),
  description: z
    .string()
    .trim()
    .min(5, "Deskripsi kategori minimal 5 karakter.")
    .max(500, "Deskripsi maksimal 500 karakter."),
  default_urgency: z.enum(URGENCY_LEVELS).default("medium"),
  display_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Minimal satu field harus diperbarui.",
);

export const createUserSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(10, "Kata sandi minimal 10 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter.")
    .regex(/[A-Z]/, "Kata sandi wajib mengandung minimal 1 huruf besar.")
    .regex(/[a-z]/, "Kata sandi wajib mengandung minimal 1 huruf kecil.")
    .regex(/[0-9]/, "Kata sandi wajib mengandung minimal 1 angka."),
  full_name: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(150, "Nama lengkap maksimal 150 karakter."),
  role: z.enum(USER_ROLES),
  phone_e164: phoneE164Schema.nullable().optional(),
  is_active: z.boolean().default(true),
});

export const updateUserSchema = z
  .object({
    full_name: z.string().trim().min(2).max(150).optional(),
    role: z.enum(USER_ROLES).optional(),
    phone_e164: phoneE164Schema.nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "Minimal satu field harus diperbarui.",
  );

export const FORBIDDEN_SETTING_KEY_PATTERN =
  /(token|secret|password|service_role|encryption_key|pepper|api_key)/i;

export const updateSettingSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9_.-]+$/, "Format key pengaturan tidak valid.")
    .refine(
      (k) => !FORBIDDEN_SETTING_KEY_PATTERN.test(k),
      "Key sensitif atau kredensial rahasia dilarang disimpan di system_settings.",
    ),
  value: z.unknown(),
  description: z.string().trim().min(3).max(300).optional(),
});

export const updateWablasConfigSchema = z.object({
  wablas_notifications_enabled: z.boolean(),
  critical_sla_minutes: z.coerce.number().int().min(5).max(60),
  anonymous_token_expiry_days: z.coerce.number().int().min(7).max(365),
  emergency_hotlines: z.object({
    sapa129: z.string().trim().min(2).max(30),
    polisi: z.string().trim().min(2).max(30),
    school_bk_label: z.string().trim().min(3).max(80),
  }),
});

export const wablasTestSchema = z.object({
  phone_e164: phoneE164Schema,
});
