import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateApiAuth } from "@/lib/auth/api-guard";
import {
  createIdentifiedReportSchema,
  requestCounselingSessionSchema,
} from "@/lib/validations/student";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const STUDENT_API_DIR = path.resolve(__dirname, "../../src/app/api/student");

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files;
}

describe("student module validations and security guards", () => {
  it("validates identified report and counseling session duration/consent rules", () => {
    const validReport = createIdentifiedReportSchema.safeParse({
      category_id: VALID_UUID,
      title: "Perundungan di grup kelas",
      chronology:
        "Saya mendapat ancaman dan ejekan berulang di grup chat kelas sejak hari Senin.",
      location: "Grup Chat Kelas",
      incident_at: new Date(Date.now() - 3600_000).toISOString(),
      reporter_contact: "+6281234567890",
      consent_granted: true,
    });
    expect(validReport.success).toBe(true);

    const start = new Date(Date.now() + 2 * 3600_000);
    const validSession = requestCounselingSessionSchema.safeParse({
      counselor_teacher_id: VALID_UUID,
      mode: "in_person",
      scheduled_start_at: start.toISOString(),
      scheduled_end_at: new Date(start.getTime() + 45 * 60_000).toISOString(),
      topic: "Pendampingan pribadi",
      consent_granted: true,
    });
    expect(validSession.success).toBe(true);

    const tooShortSession = requestCounselingSessionSchema.safeParse({
      counselor_teacher_id: VALID_UUID,
      mode: "online",
      scheduled_start_at: start.toISOString(),
      scheduled_end_at: new Date(start.getTime() + 5 * 60_000).toISOString(),
      consent_granted: true,
    });
    expect(tooShortSession.success).toBe(false);
  });

  it("blocks non-student roles and missing CSRF Origin on Student API routes", async () => {
    const allowedOrigin = "https://rangkul.sch.id";

    for (const nonStudent of ["admin", "counselor", "management"] as const) {
      const res = await evaluateApiAuth(
        new Request("https://rangkul.sch.id/api/student/dashboard", {
          method: "GET",
        }),
        {
          allowedRoles: ["student"],
          allowedOrigin,
          resolveUser: async () => ({
            id: "u1",
            email: "staff@rangkul.sch.id",
            role: nonStudent,
            fullName: "Staff",
            phoneE164: null,
            isActive: true,
          }),
        },
      );
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.response.status).toBe(403);
    }

    const csrfBlocked = await evaluateApiAuth(
      new Request("https://rangkul.sch.id/api/student/reports", {
        method: "POST",
        headers: { origin: "https://attacker.example" },
      }),
      {
        allowedRoles: ["student"],
        allowedOrigin,
        resolveUser: async () => ({
          id: "s1",
          email: "siswa@rangkul.sch.id",
          role: "student",
          fullName: "Siswa",
          phoneE164: null,
          isActive: true,
        }),
      },
    );
    expect(csrfBlocked.ok).toBe(false);
    if (!csrfBlocked.ok) expect(csrfBlocked.response.status).toBe(403);
  });

  it("verifies Student API routes never access case_notes, counseling_records, anonymous_access, or counselor whatsapp numbers", () => {
    const files = collectTsFiles(STUDENT_API_DIR);
    expect(files.length).toBeGreaterThanOrEqual(6);

    const forbiddenTables =
      /\.from\(\s*['"](case_notes|counseling_records|anonymous_access|notification_outbox)['"]\s*\)/;
    const forbiddenFields = /whatsapp_phone_e164|storage_object_path/;

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(
        forbiddenTables.test(content),
        `Forbidden table reference in ${filePath}`,
      ).toBe(false);
      expect(
        forbiddenFields.test(content),
        `Forbidden sensitive field reference in ${filePath}`,
      ).toBe(false);
    }
  });
});
