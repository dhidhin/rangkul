import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (entry.isFile() && exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function normalizeRelPath(absPath: string): string {
  return path.relative(process.cwd(), absPath).replace(/\\/g, "/");
}

describe("Milestone 9 — Production Security Hardening Audit", () => {
  const srcDir = path.join(process.cwd(), "src");
  const allSrcFiles = walkFiles(srcDir, [".ts", ".tsx"]);

  it("exposes zero server secrets or server-only modules in client components", () => {
    const clientFiles = allSrcFiles.filter((filePath) => {
      const content = fs.readFileSync(filePath, "utf8").trimStart();
      return (
        content.startsWith(`"use client"`) || content.startsWith(`'use client'`)
      );
    });

    expect(clientFiles.length).toBeGreaterThan(10);

    const forbiddenServerImports = [
      "@/lib/env",
      "@/lib/supabase/admin",
      "@/lib/crypto/field-encryption",
      "@/lib/crypto/anonymous-token",
      '"server-only"',
      "'server-only'",
    ];

    const forbiddenSecrets = [
      "SUPABASE_SERVICE_ROLE_KEY",
      "WABLAS_WEBHOOK_SECRET",
      "FIELD_ENCRYPTION_KEYS_JSON",
      "ANONYMOUS_TOKEN_PEPPER",
      "ANONYMOUS_SESSION_SECRET",
      "INTERNAL_EDGE_SHARED_SECRET",
      "MALWARE_SCANNER_API_KEY",
    ];

    for (const filePath of clientFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = normalizeRelPath(filePath);

      for (const imp of forbiddenServerImports) {
        expect(content, `${rel} imports forbidden module ${imp}`).not.toContain(
          imp,
        );
      }

      expect(
        content,
        `${rel} accesses non-public process.env variable`,
      ).not.toMatch(/process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)[A-Z0-9_]+/);

      for (const secretKey of forbiddenSecrets) {
        expect(
          content,
          `${rel} references forbidden secret ${secretKey}`,
        ).not.toContain(secretKey);
      }
    }
  });

  it("ensures every API route enforces requireApiAuth, requireAnonymousSession, or explicit public allowlist", () => {
    const apiRoutes = walkFiles(path.join(srcDir, "app", "api"), [".ts"]).filter(
      (f) => f.endsWith(`${path.sep}route.ts`),
    );

    expect(apiRoutes.length).toBeGreaterThanOrEqual(30);

    const publicOrSessionBootstrapAllowlist = new Set([
      "src/app/api/health/route.ts",
      "src/app/api/public/metadata/route.ts",
      "src/app/api/auth/me/route.ts",
      "src/app/api/auth/logout/route.ts",
      "src/app/api/anonymous/reports/route.ts",
      "src/app/api/anonymous/session/route.ts",
      "src/app/api/anonymous/recover/route.ts",
    ]);

    for (const routeFile of apiRoutes) {
      const rel = normalizeRelPath(routeFile);
      if (publicOrSessionBootstrapAllowlist.has(rel)) {
        continue;
      }

      const content = fs.readFileSync(routeFile, "utf8");
      const hasGuard =
        content.includes("requireApiAuth") ||
        content.includes("requireAnonymousSession");

      expect(
        hasGuard,
        `API route ${rel} is missing requireApiAuth or requireAnonymousSession`,
      ).toBe(true);
    }
  });

  it("contains zero unsafe DOM XSS or dynamic code execution sinks in src/", () => {
    const unsafePatterns = [
      /dangerouslySetInnerHTML/,
      /\.innerHTML\s*=/,
      /\beval\s*\(/,
      /new\s+Function\s*\(/,
    ];

    for (const filePath of allSrcFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = normalizeRelPath(filePath);
      for (const pattern of unsafePatterns) {
        expect(
          content,
          `${rel} matched unsafe sink pattern ${pattern.source}`,
        ).not.toMatch(pattern);
      }
    }
  });

  it("enables PostgreSQL Row-Level Security (RLS) on all 22 core tables", () => {
    const schemaSql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "202611300001_enums_and_tables.sql",
      ),
      "utf8",
    );
    const rlsSql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "202611300003_rls_policies.sql",
      ),
      "utf8",
    );

    const tableMatches = Array.from(
      schemaSql.matchAll(/CREATE TABLE public\.([a-z0-9_]+)\s*\(/g),
    ).map((m) => m[1]);

    expect(tableMatches).toHaveLength(22);

    for (const tableName of tableMatches) {
      const expectedStmt = `ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;`;
      expect(
        rlsSql,
        `Missing ENABLE ROW LEVEL SECURITY for table ${tableName}`,
      ).toContain(expectedStmt);
    }
  });

  it("configures strict Next.js security headers and disables X-Powered-By", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(typeof nextConfig.headers).toBe("function");

    const headerRules = (await nextConfig.headers?.()) ?? [];
    const globalRule = headerRules.find((r) => r.source === "/(.*)");
    expect(globalRule).toBeDefined();

    const headerMap = new Map(
      (globalRule?.headers ?? []).map((h) => [h.key, h.value]),
    );

    expect(headerMap.get("Strict-Transport-Security")).toContain(
      "max-age=63072000",
    );
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe("no-referrer");
    expect(headerMap.get("Permissions-Policy")).toContain("geolocation=()");

    const csp = headerMap.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("ensures anonymous routes and helpers never read client IP or User-Agent headers", () => {
    const anonFiles = [
      ...walkFiles(path.join(srcDir, "app", "api", "anonymous"), [".ts"]),
      ...walkFiles(path.join(srcDir, "lib", "anonymous"), [".ts"]),
    ];

    expect(anonFiles.length).toBeGreaterThanOrEqual(5);

    const forbiddenHeaders = [
      "x-forwarded-for",
      "x-real-ip",
      "cf-connecting-ip",
      "true-client-ip",
      "user-agent",
    ];

    for (const filePath of anonFiles) {
      const stripped = fs
        .readFileSync(filePath, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "")
        .toLowerCase();
      const rel = normalizeRelPath(filePath);
      for (const hdr of forbiddenHeaders) {
        expect(
          stripped,
          `${rel} references tracking header "${hdr}" in executable code`,
        ).not.toContain(hdr);
      }
    }
  });
});
