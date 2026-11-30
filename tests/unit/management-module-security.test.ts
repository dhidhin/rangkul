import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateApiAuth } from "@/lib/auth/api-guard";
import { parseManagementRange } from "@/lib/management/query";
import {
  buildAggregateCsv,
  buildAggregatePdfBuffer,
  escapeCsvCell,
  type ManagementAggregateSnapshot,
} from "@/lib/management/export-builder";

const SAMPLE_SNAPSHOT: ManagementAggregateSnapshot = {
  generatedAtIso: "2026-11-30T10:00:00.000Z",
  fromLabel: "2026-11-01",
  toLabel: "2026-11-30",
  granularity: "month",
  overview: {
    total_reports: 12,
    open_reports: 5,
    resolved_reports: 7,
    critical_reports: 2,
    avg_first_response_minutes: 18.5,
    avg_resolution_hours: 14.2,
  },
  categories: [
    {
      category_id: "cat-1",
      category_name: "=SUM(1,2) Perundungan Verbal",
      total_count: 8,
      resolved_count: 5,
      critical_count: 1,
    },
    {
      category_id: "cat-2",
      category_name: "Perundungan Siber",
      total_count: 4,
      resolved_count: 2,
      critical_count: 1,
    },
  ],
  classes: [
    {
      class_label: "XI IPA 1",
      grade_level: 11,
      total_count: 5,
      is_suppressed: false,
    },
    {
      class_label: "Kelas Lainnya (< 3 laporan)",
      grade_level: null,
      total_count: 2,
      is_suppressed: true,
    },
  ],
  trends: [
    {
      period_start: "2026-11-01T00:00:00.000Z",
      submitted_count: 12,
      resolved_count: 7,
    },
  ],
  sla: [
    {
      urgency: "critical",
      sla_target_minutes: 15,
      total_reports: 2,
      responded_reports: 2,
      within_sla_count: 2,
      avg_response_minutes: 9.5,
    },
  ],
};

function collectFilesRecursively(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(full));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

describe("Milestone 8 — Management Analytics & Security Controls", () => {
  it("parses valid management date ranges and rejects inverted or malformed inputs", () => {
    const valid = parseManagementRange(
      "https://rangkul.local/api/management/overview?from=2026-11-01&to=2026-11-30&granularity=week",
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.granularity).toBe("week");
      expect(valid.data.from).not.toBeNull();
      expect(valid.data.to).not.toBeNull();
    }

    const inverted = parseManagementRange(
      "https://rangkul.local/api/management/overview?from=2026-11-30&to=2026-11-01",
    );
    expect(inverted.ok).toBe(false);

    const invalidGranularity = parseManagementRange(
      "https://rangkul.local/api/management/stats/trends?granularity=day",
    );
    expect(invalidGranularity.ok).toBe(false);

    const invalidCalendarDate = parseManagementRange(
      "https://rangkul.local/api/management/overview?from=2026-02-30",
    );
    expect(invalidCalendarDate.ok).toBe(false);
  });

  it("prevents CSV formula injection and builds clean k-anonymous CSV exports", () => {
    expect(escapeCsvCell("=cmd|'/C calc'!A0")).toBe(`"'=cmd|'/C calc'!A0"`);
    expect(escapeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(escapeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe(`"'@SUM(A1:A2)"`);
    expect(escapeCsvCell("  =HYPERLINK(\"https://evil\")")).toBe(
      `"'  =HYPERLINK(""https://evil"")"`,
    );

    const csv = buildAggregateCsv(SAMPLE_SNAPSHOT);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`"'=SUM(1,2) Perundungan Verbal"`);
    expect(csv).toContain("Kelas Lainnya (< 3 laporan)");
    expect(csv).not.toMatch(/RNK-\d{4}/);
  });

  it("generates a structurally valid multi-section PDF buffer", () => {
    const pdf = buildAggregatePdfBuffer(SAMPLE_SNAPSHOT);
    const latinText = pdf.toString("latin1");
    expect(latinText.startsWith("%PDF-1.4")).toBe(true);
    expect(latinText.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(latinText).toContain("xref");
    expect(latinText).toContain("RANGKUL - LAPORAN STATISTIK AGREGAT MANAJEMEN");
    expect(latinText).toContain("Kelas Lainnya");
    expect(latinText).not.toMatch(/RNK-\d{4}/);
  });

  it("blocks non-management roles at the API auth guard layer", async () => {
    const roles: Array<"student" | "counselor" | "admin" | "management"> = [
      "student",
      "counselor",
      "admin",
      "management",
    ];

    for (const role of roles) {
      const request = new Request(
        "https://rangkul.local/api/management/overview",
        { method: "GET" },
      );
      const res = await evaluateApiAuth(request, {
        allowedRoles: ["management"],
        resolveUser: async () => ({
          id: "00000000-0000-0000-0000-000000000099",
          email: `${role}@sekolah.sch.id`,
          role,
          fullName: `User ${role}`,
          phoneE164: null,
          isActive: true,
        }),
      });

      if (role === "management") {
        expect(res.ok).toBe(true);
      } else {
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.response.status).toBe(403);
        }
      }
    }
  });

  it("enforces RPC-only aggregate queries across all management endpoints (zero direct table queries)", () => {
    const apiDir = path.join(process.cwd(), "src", "app", "api", "management");
    const libDir = path.join(process.cwd(), "src", "lib", "management");
    const apiFiles = collectFilesRecursively(apiDir);
    const libFiles = collectFilesRecursively(libDir);

    expect(apiFiles.length).toBe(6);

    for (const filePath of apiFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).toContain("requireApiAuth");
      expect(content).toContain(`"management"`);
      expect(content).not.toContain(".from(");
    }

    for (const filePath of libFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toMatch(
        /(?:supabase|admin|client)\s*\.from\s*\(/i,
      );
      expect(content).not.toMatch(/\.from\s*\(\s*["'](?:reports|report_|case_|counseling_|profiles|students|teachers|anonymous_)/);
    }
  });
});
