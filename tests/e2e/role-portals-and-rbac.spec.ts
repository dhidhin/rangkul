import { expect, test } from "@playwright/test";

const SENSITIVE_SERVER_KEYS = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "WABLAS_TOKEN",
  "WABLAS_SECRET_KEY",
  "FIELD_ENCRYPTION_KEYS_JSON",
  "ANONYMOUS_TOKEN_PEPPER",
  "ANONYMOUS_SESSION_SECRET",
  "INTERNAL_EDGE_SHARED_SECRET",
];

test.describe("T-E2E-02 to T-E2E-05 — Auth UI, Secret Isolation & Cross-Role API Boundaries", () => {
  test("validates login form inputs accessibly and prevents client secret leakage", async ({
    page,
  }) => {
    const loadedJsBodies: string[] = [];
    page.on("response", async (res) => {
      if (
        res.status() === 200 &&
        res.url().includes("/_next/static/") &&
        res.headers()["content-type"]?.includes("javascript")
      ) {
        try {
          loadedJsBodies.push(await res.text());
        } catch {
          // Ignore aborted asset fetches.
        }
      }
    });

    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(page.getByText("Masuk ke Portal Rangkul")).toBeVisible();

    // Empty submission shows Zod client validation messages
    await page.getByRole("button", { name: /Masuk ke Rangkul/i }).click();
    await expect(
      page.getByText("Masukkan alamat email yang valid."),
    ).toBeVisible();
    await expect(page.getByText("Kata sandi wajib diisi.")).toBeVisible();

    const html = await page.content();
    for (const secretKey of SENSITIVE_SERVER_KEYS) {
      expect(html).not.toContain(secretKey);
      for (const jsBody of loadedJsBodies) {
        expect(jsBody).not.toContain(secretKey);
      }
    }
  });

  test("enforces role-specific API boundaries when unauthenticated across all 4 portals", async ({
    request,
  }) => {
    const checks: Array<{ method: "GET" | "POST"; url: string }> = [
      // T-E2E-02 Student portal APIs
      { method: "GET", url: "/api/student/dashboard" },
      { method: "GET", url: "/api/student/counseling-sessions" },
      // T-E2E-03 Counselor workspace APIs
      { method: "GET", url: "/api/counselor/dashboard" },
      { method: "GET", url: "/api/counselor/reports" },
      // T-E2E-04 Admin console APIs
      { method: "GET", url: "/api/admin/categories" },
      { method: "GET", url: "/api/admin/audit-logs" },
      // T-E2E-05 Management analytics & export APIs
      { method: "GET", url: "/api/management/stats/categories" },
      { method: "GET", url: "/api/management/stats/classes" },
      { method: "GET", url: "/api/management/export?format=pdf" },
    ];

    for (const item of checks) {
      const res =
        item.method === "GET"
          ? await request.get(item.url)
          : await request.post(item.url, { data: {} });
      expect(res.status(), `Expected 401 on ${item.url}`).toBe(401);
      expect(res.headers()["cache-control"]).toBe("no-store");
    }
  });
});
