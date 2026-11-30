import { expect, test } from "@playwright/test";

const PUBLIC_PAGES = ["/", "/lapor", "/lacak", "/perlindungan", "/login"];

test.describe("Public Portal, Security Headers & Accessibility Baseline", () => {
  test("serves /api/health with ok status and no-store cache control", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toBe("no-store");
    expect(res.headers()["x-powered-by"]).toBeUndefined();

    const body = (await res.json()) as {
      data: { status: string; service: string };
      meta: { requestId: string };
    };
    expect(body.data.status).toBe("ok");
    expect(body.data.service).toBe("rangkul");
    expect(body.meta.requestId).toBeTruthy();
  });

  for (const route of PUBLIC_PAGES) {
    test(`enforces security headers, landmark accessibility, and mobile fit on ${route}`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response).not.toBeNull();
      expect(response?.status()).toBe(200);

      const headers = response?.headers() ?? {};
      expect(headers["x-powered-by"]).toBeUndefined();
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["referrer-policy"]).toBe("no-referrer");
      expect(headers["permissions-policy"]).toContain("geolocation=()");
      expect(headers["content-security-policy"]).toContain("default-src 'self'");
      expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(headers["strict-transport-security"]).toContain("max-age=63072000");

      await expect(page.locator("html")).toHaveAttribute("lang", "id");
      await expect(page.locator("main#main-content")).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Langsung ke konten utama" }),
      ).toHaveAttribute("href", "#main-content");
      await expect(page.locator("h1, h2").first()).toBeVisible();

      if (route !== "/login") {
        await expect(
          page.getByRole("button", { name: /Keluar Cepat/i }),
        ).toBeVisible();
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow).toBe(false);
      expect(pageErrors).toEqual([]);
    });
  }

  test("redirects unauthenticated navigation on protected role portals to /login", async ({
    page,
  }) => {
    for (const protectedPath of [
      "/student",
      "/counselor",
      "/admin",
      "/management",
    ]) {
      await page.goto(protectedPath, { waitUntil: "domcontentloaded" });
      const current = new URL(page.url());
      expect(current.pathname).toBe("/login");
      expect(current.searchParams.get("next")).toBe(protectedPath);
    }
  });

  test("rejects unauthenticated requests across all protected role APIs with 401", async ({
    request,
  }) => {
    const protectedEndpoints = [
      "/api/student/dashboard",
      "/api/counselor/reports",
      "/api/admin/users",
      "/api/management/overview",
      "/api/management/export?format=csv",
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
      expect(res.headers()["cache-control"]).toBe("no-store");
      expect(res.headers()["x-request-id"]).toBeTruthy();
    }
  });
});
