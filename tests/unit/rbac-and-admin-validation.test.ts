import { describe, expect, it } from "vitest";
import {
  canRoleAccessPath,
  getRequiredRoleForPath,
  ROLE_HOME_PATH,
  sanitizeRedirectPath,
} from "@/lib/auth/rbac";
import {
  createCategorySchema,
  createClassSchema,
  createStudentSchema,
  createTeacherSchema,
  createUserSchema,
  updateSettingSchema,
} from "@/lib/validations/admin";
import { formatApiErrorMessage } from "@/lib/api/client-fetch";

describe("rbac and admin validations", () => {
  it("resolves protected role prefixes and enforces role-path boundaries", () => {
    expect(getRequiredRoleForPath("/")).toBeNull();
    expect(getRequiredRoleForPath("/login")).toBeNull();
    expect(getRequiredRoleForPath("/student")).toBe("student");
    expect(getRequiredRoleForPath("/student/reports/123")).toBe("student");
    expect(getRequiredRoleForPath("/counselor/cases")).toBe("counselor");
    expect(getRequiredRoleForPath("/admin/users")).toBe("admin");
    expect(getRequiredRoleForPath("/management/export")).toBe("management");

    expect(canRoleAccessPath("admin", "/admin/classes")).toBe(true);
    expect(canRoleAccessPath("admin", "/counselor")).toBe(false);
    expect(canRoleAccessPath("student", "/admin")).toBe(false);
    expect(canRoleAccessPath("counselor", "/management")).toBe(false);
    expect(ROLE_HOME_PATH.admin).toBe("/admin");
  });

  it("blocks open-redirect payloads in sanitizeRedirectPath", () => {
    expect(sanitizeRedirectPath("/admin/classes", "/admin")).toBe(
      "/admin/classes",
    );
    expect(sanitizeRedirectPath("//evil.example/phish", "/student")).toBe(
      "/student",
    );
    expect(sanitizeRedirectPath("https://evil.example", "/student")).toBe(
      "/student",
    );
    expect(sanitizeRedirectPath("/\\evil.example", "/student")).toBe(
      "/student",
    );
    expect(sanitizeRedirectPath(undefined, "/counselor")).toBe("/counselor");
  });

  it("validates Admin master-data schemas and rejects weak passwords or invalid formats", () => {
    expect(
      createClassSchema.parse({
        code: "x-ipa-1",
        name: "Kelas X IPA 1",
        grade_level: 10,
        academic_year: "2026/2027",
      }).code,
    ).toBe("X-IPA-1");

    expect(() =>
      createClassSchema.parse({
        code: "X",
        name: "Invalid",
        grade_level: 13,
        academic_year: "2026",
      }),
    ).toThrow();

    expect(() =>
      createStudentSchema.parse({
        nisn: "123",
        class_id: "not-a-uuid",
      }),
    ).toThrow();

    expect(() =>
      createTeacherSchema.parse({
        profile_id: "11111111-1111-4111-8111-111111111111",
        whatsapp_phone_e164: "081234567890", // Must be +62...
      }),
    ).toThrow();

    expect(() =>
      createCategorySchema.parse({
        slug: "Invalid Slug!",
        name: "Ab",
        description: "Ok",
      }),
    ).toThrow();

    expect(() =>
      createUserSchema.parse({
        email: "bk@sekolah.sch.id",
        password: "weakpassword",
        full_name: "Guru BK",
        role: "counselor",
      }),
    ).toThrow();
  });

  it("rejects forbidden secret keys in system_settings updates", () => {
    const forbiddenKeys = [
      "wablas_token",
      "wablas_secret_key",
      "supabase_service_role_key",
      "field_encryption_key",
      "anonymous_token_pepper",
      "external_api_key",
    ];

    for (const key of forbiddenKeys) {
      const parsed = updateSettingSchema.safeParse({
        key,
        value: "should-never-be-allowed",
      });
      expect(parsed.success, `Key '${key}' must be rejected`).toBe(false);
    }

    const valid = updateSettingSchema.safeParse({
      key: "critical_sla_minutes",
      value: 15,
    });
    expect(valid.success).toBe(true);
  });

  it("formats flattened Zod error details into readable field-specific messages", () => {
    const parsed = createUserSchema.safeParse({
      email: "bk@sekolah.sch.id",
      password: "abc",
      full_name: "Guru BK",
      role: "counselor",
      phone_e164: "08123456789",
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const formatted = formatApiErrorMessage(
        "Data yang dikirim tidak valid.",
        parsed.error.flatten(),
      );
      expect(formatted).toContain("Data yang dikirim tidak valid.");
      expect(formatted).toContain("Kata sandi minimal 10 karakter.");
      expect(formatted).toContain("Telepon: Format nomor harus E.164");
    }

    expect(formatApiErrorMessage("Gagal.", undefined)).toBe("Gagal.");
  });
});
