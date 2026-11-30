import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateApiAuth } from "@/lib/auth/api-guard";
import {
  createCounselingSessionSchema,
  revokeAnonymousTokenSchema,
  updateReportStatusSchema,
  updateReportUrgencySchema,
  upsertCounselingRecordSchema,
} from "@/lib/validations/counselor";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const COUNSELOR_API_DIR = path.resolve(
  __dirname,
  "../../src/app/api/counselor",
);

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

describe("counselor module validations and security boundaries", () => {
  it("validates counselor status, urgency, token revocation, session, and private record schemas", () => {
    expect(
      updateReportStatusSchema.safeParse({
        to_status: "reviewing",
      }).success,
    ).toBe(true);

    expect(
      updateReportUrgencySchema.safeParse({
        urgency: "critical",
        reason: "no",
      }).success,
    ).toBe(false);

    expect(
      revokeAnonymousTokenSchema.safeParse({
        reason: "Pelapor melaporkan token diketahui pihak lain.",
      }).success,
    ).toBe(true);

    const start = new Date(Date.now() + 3600_000);
    expect(
      createCounselingSessionSchema.safeParse({
        student_id: VALID_UUID,
        mode: "in_person",
        scheduled_start_at: start.toISOString(),
        scheduled_end_at: new Date(start.getTime() + 45 * 60_000).toISOString(),
        location_or_link: "Ruang BK 1",
      }).success,
    ).toBe(true);

    expect(
      upsertCounselingRecordSchema.safeParse({
        assessment: "Asesmen awal kondisi psikososial siswa stabil.",
        summary: "Siswa merasa lebih tenang setelah sesi konseling pertama.",
        risk_level: "medium",
      }).success,
    ).toBe(true);
  });

  it("blocks non-counselor roles and foreign CSRF Origin on Counselor API routes", async () => {
    const allowedOrigin = "https://rangkul.sch.id";

    for (const nonCounselor of ["student", "admin", "management"] as const) {
      const res = await evaluateApiAuth(
        new Request("https://rangkul.sch.id/api/counselor/dashboard", {
          method: "GET",
        }),
        {
          allowedRoles: ["counselor"],
          allowedOrigin,
          resolveUser: async () => ({
            id: "u1",
            email: "other@rangkul.sch.id",
            role: nonCounselor,
            fullName: "Other",
            phoneE164: null,
            isActive: true,
          }),
        },
      );
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.response.status).toBe(403);
    }

    const csrfBlocked = await evaluateApiAuth(
      new Request("https://rangkul.sch.id/api/counselor/reports/1/status", {
        method: "PATCH",
        headers: { origin: "https://attacker.example" },
      }),
      {
        allowedRoles: ["counselor"],
        allowedOrigin,
        resolveUser: async () => ({
          id: "c1",
          email: "bk@rangkul.sch.id",
          role: "counselor",
          fullName: "Guru BK",
          phoneE164: null,
          isActive: true,
        }),
      },
    );
    expect(csrfBlocked.ok).toBe(false);
    if (!csrfBlocked.ok) expect(csrfBlocked.response.status).toBe(403);
  });

  it("enforces fail-closed 60s signed URLs, per-counselor counseling_records isolation, and zero token_hash exposure", () => {
    const files = collectTsFiles(COUNSELOR_API_DIR);
    expect(files.length).toBeGreaterThanOrEqual(11);

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(
        /token_hash|recovery_code_hash/.test(content),
        `Secret anonymous hash referenced in ${filePath}`,
      ).toBe(false);
    }

    const signedUrlRoute = fs.readFileSync(
      path.join(COUNSELOR_API_DIR, "attachments/[id]/signed-url/route.ts"),
      "utf8",
    );
    expect(signedUrlRoute).toMatch(/scan_status\s*!==\s*["']clean["']/);
    expect(signedUrlRoute).toMatch(/SIGNED_URL_EXPIRES_SECONDS\s*=\s*60/);

    const recordsRoute = fs.readFileSync(
      path.join(
        COUNSELOR_API_DIR,
        "counseling-records/[sessionId]/route.ts",
      ),
      "utf8",
    );
    expect(recordsRoute).toMatch(/counselor_teacher_id\s*!==\s*teacherId/);
    expect(recordsRoute).toMatch(/403/);
  });
});
