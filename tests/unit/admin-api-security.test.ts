import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateApiAuth } from "@/lib/auth/api-guard";

const ADMIN_API_DIR = path.resolve(__dirname, "../../src/app/api/admin");

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("admin API security and boundary guards", () => {
  it("blocks mutating requests with missing or foreign Origin (CSRF)", async () => {
    const allowedOrigin = "https://rangkul.sch.id";

    const missingOriginReq = new Request("https://rangkul.sch.id/api/admin/classes", {
      method: "POST",
    });
    const missingRes = await evaluateApiAuth(missingOriginReq, {
      allowedRoles: ["admin"],
      allowedOrigin,
      resolveUser: async () => ({
        id: "u1",
        email: "admin@rangkul.sch.id",
        role: "admin",
        fullName: "Admin",
        phoneE164: null,
        isActive: true,
      }),
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.response.status).toBe(403);
    }

    const evilOriginReq = new Request("https://rangkul.sch.id/api/admin/classes", {
      method: "DELETE",
      headers: { origin: "https://evil.example" },
    });
    const evilRes = await evaluateApiAuth(evilOriginReq, {
      allowedRoles: ["admin"],
      allowedOrigin,
      resolveUser: async () => ({
        id: "u1",
        email: "admin@rangkul.sch.id",
        role: "admin",
        fullName: "Admin",
        phoneE164: null,
        isActive: true,
      }),
    });
    expect(evilRes.ok).toBe(false);
    if (!evilRes.ok) {
      expect(evilRes.response.status).toBe(403);
    }
  });

  it("enforces 401 unauthenticated and 403 for non-admin roles", async () => {
    const req = new Request("https://rangkul.sch.id/api/admin/classes", {
      method: "GET",
    });

    const unauth = await evaluateApiAuth(req, {
      allowedRoles: ["admin"],
      resolveUser: async () => null,
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.response.status).toBe(401);
    }

    for (const nonAdminRole of ["student", "counselor", "management"] as const) {
      const forbidden = await evaluateApiAuth(req, {
        allowedRoles: ["admin"],
        resolveUser: async () => ({
          id: "u2",
          email: "user@rangkul.sch.id",
          role: nonAdminRole,
          fullName: "User",
          phoneE164: null,
          isActive: true,
        }),
      });
      expect(forbidden.ok).toBe(false);
      if (!forbidden.ok) {
        expect(forbidden.response.status).toBe(403);
      }
    }

    const adminOk = await evaluateApiAuth(
      new Request("https://rangkul.sch.id/api/admin/classes", {
        method: "POST",
        headers: { origin: "https://rangkul.sch.id" },
      }),
      {
        allowedRoles: ["admin"],
        allowedOrigin: "https://rangkul.sch.id",
        resolveUser: async () => ({
          id: "u1",
          email: "admin@rangkul.sch.id",
          role: "admin",
          fullName: "Admin",
          phoneE164: null,
          isActive: true,
        }),
      },
    );
    expect(adminOk.ok).toBe(true);
  });

  it("verifies no Admin API route queries sensitive case/counseling tables or reads Wablas secrets", () => {
    const adminRouteFiles = collectTsFiles(ADMIN_API_DIR);
    expect(adminRouteFiles.length).toBeGreaterThanOrEqual(10);

    const forbiddenTablePattern =
      /\.from\(\s*['"](reports|report_identities|report_parties|report_attachments|case_assignments|case_notes|case_messages|case_status_history|counseling_sessions|counseling_records|anonymous_access|notification_outbox)['"]\s*\)/;
    const forbiddenSecretPattern = /WABLAS_TOKEN|WABLAS_SECRET_KEY/;

    for (const filePath of adminRouteFiles) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(
        forbiddenTablePattern.test(source),
        `Forbidden sensitive table query found in ${filePath}`,
      ).toBe(false);
      expect(
        forbiddenSecretPattern.test(source),
        `Forbidden Wablas secret reference found in ${filePath}`,
      ).toBe(false);
    }
  });
});
