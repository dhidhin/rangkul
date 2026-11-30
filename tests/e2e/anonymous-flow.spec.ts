import { expect, test } from "@playwright/test";

test.describe("T-E2E-01 — Anonymous Reporting, Tracking, Chat & Token Recovery", () => {
  test("completes anonymous report submission, status tracking, chat, and recovery rotation", async ({
    page,
  }) => {
    const createdNumber = "RNK-202611-E2E991";
    const initialToken = "tok_initial_e2e_secret_1234567890abcdef";
    const initialRecovery = "REC1-2222-3333-4444";
    const rotatedToken = "tok_rotated_e2e_secret_fedcba0987654321";
    const rotatedRecovery = "REC2-5555-6666-7777";

    let sessionActive = false;
    const messages: Array<{
      id: string;
      senderType: string;
      body: string;
      createdAt: string;
    }> = [];

    await page.route("**/api/public/metadata", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            categories: [
              {
                id: "cat-e2e-1",
                slug: "perundungan-verbal",
                name: "Perundungan Verbal",
                description: "Ejekan, penghinaan, atau intimidasi kata-kata.",
                default_urgency: "medium",
              },
            ],
            classes: [
              {
                id: "cls-e2e-1",
                code: "XI-IPA-1",
                name: "XI IPA 1",
                grade_level: 11,
              },
            ],
            settings: {
              maxAttachmentsPerReport: 5,
              maxAttachmentSizeMb: 10,
              emergencyHotlines: {
                sapa129: "129 / 0811-1129-129",
                polisi: "110",
                school_bk_label: "Ruang BK Sekolah",
              },
            },
          },
          meta: { requestId: "e2e-meta-1" },
        }),
      });
    });

    await page.route("**/api/anonymous/reports", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            reportNumber: createdNumber,
            accessToken: initialToken,
            recoveryCode: initialRecovery,
            expiresAt: "2027-02-28T00:00:00.000Z",
            isEmergency: false,
          },
          meta: { requestId: "e2e-create-1" },
        }),
      });
    });

    await page.route("**/api/anonymous/session", async (route) => {
      const method = route.request().method();
      if (method === "POST") {
        sessionActive = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: { authenticated: true },
            meta: { requestId: "e2e-sess-1" },
          }),
        });
        return;
      }
      sessionActive = false;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { closed: true }, meta: { requestId: "e2e-sess-del" } }),
      });
    });

    await page.route("**/api/anonymous/report", async (route) => {
      if (!sessionActive) {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "ANON_UNAUTHORIZED",
              message: "Sesi anonim belum dibuka.",
              requestId: "e2e-unauth",
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            id: "rep-e2e-1",
            reportNumber: createdNumber,
            categoryName: "Perundungan Verbal",
            status: "submitted",
            urgency: "medium",
            isEmergency: false,
            title: "Intimidasi verbal di koridor kantin",
            location: "Koridor Kantin Lantai 1",
            incidentAt: "2026-11-30T09:30:00.000Z",
            createdAt: "2026-11-30T10:00:00.000Z",
            timeline: [
              {
                id: "hist-1",
                from_status: null,
                to_status: "submitted",
                created_at: "2026-11-30T10:00:00.000Z",
              },
            ],
            attachments: [],
          },
          meta: { requestId: "e2e-report-1" },
        }),
      });
    });

    await page.route("**/api/anonymous/messages**", async (route) => {
      if (!sessionActive) {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "ANON_UNAUTHORIZED",
              message: "Sesi anonim belum dibuka.",
              requestId: "e2e-msg-unauth",
            },
          }),
        });
        return;
      }

      if (route.request().method() === "POST") {
        const payload = (await route.request().postDataJSON()) as { body: string };
        const createdMsg = {
          id: `msg-${messages.length + 1}`,
          senderType: "anonymous_reporter",
          body: payload.body,
          createdAt: new Date().toISOString(),
        };
        messages.push(createdMsg);
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            data: createdMsg,
            meta: { requestId: "e2e-msg-post" },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { messages },
          meta: { requestId: "e2e-msg-get" },
        }),
      });
    });

    await page.route("**/api/anonymous/recover", async (route) => {
      sessionActive = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            reportNumber: createdNumber,
            accessToken: rotatedToken,
            recoveryCode: rotatedRecovery,
          },
          meta: { requestId: "e2e-recover-1" },
        }),
      });
    });

    // 1. Wizard /lapor
    await page.goto("/lapor");
    await expect(
      page.getByText("Perlindungan & Kejujuran Anonimitas"),
    ).toBeVisible();
    await page.getByRole("button", { name: /Saya Mengerti, Lanjutkan/i }).click();

    await expect(
      page.getByText("Pilih Kategori & Kondisi Keamanan"),
    ).toBeVisible();
    await page.getByRole("button", { name: /Lanjut ke Detail/i }).click();

    await page.locator("#anon-title").fill("Intimidasi verbal di koridor kantin");
    await page
      .locator("#anon-chronology")
      .fill(
        "Beberapa siswa menghalangi jalan sambil melontarkan ejekan berulang kali saat jam istirahat.",
      );
    await page.locator("#anon-location").fill("Koridor Kantin Lantai 1");
    await page.getByRole("button", { name: /Tinjau Laporan/i }).click();

    await expect(page.getByText("Tinjau & Kirim Laporan Anonim")).toBeVisible();
    await page
      .getByLabel(/Saya menyatakan laporan ini dibuat dengan itikad baik/i)
      .check();
    await page.getByRole("button", { name: /Kirim Laporan Anonim/i }).click();

    // Verify one-time credentials display
    await expect(page.getByText(createdNumber)).toBeVisible();
    await expect(page.getByText(initialToken)).toBeVisible();
    await expect(page.getByText(initialRecovery)).toBeVisible();

    await page
      .getByLabel(/Saya sudah menyalin atau mengunduh Nomor Laporan/i)
      .check();
    await page
      .getByRole("link", { name: /Buka Halaman Lacak & Chat Anonim/i })
      .click();

    // 2. Tracker /lacak login + chat
    await expect(page).toHaveURL(/\/lacak/);
    await page.locator("#track-num").fill(createdNumber);
    await page.locator("#track-token").fill(initialToken);
    await page.getByRole("button", { name: /Buka Status & Chat/i }).click();

    await expect(
      page.getByText("Intimidasi verbal di koridor kantin"),
    ).toBeVisible();
    await expect(page.getByText("Terkirim").first()).toBeVisible();

    await page
      .getByPlaceholder("Tulis pesan untuk Guru BK...")
      .fill("Mohon pendampingan saat jam pulang sekolah.");
    await page.getByRole("button", { name: /Kirim Pesan Aman/i }).click();
    await expect(
      page.getByText("Mohon pendampingan saat jam pulang sekolah."),
    ).toBeVisible();

    // 3. Close session & rotate credentials via recovery code
    await page.getByRole("button", { name: /Tutup Sesi Anonim/i }).click();
    await page
      .getByRole("button", { name: /Lupa Token \(Kode Pemulihan\)/i })
      .click();

    await page.locator("#track-num").fill(createdNumber);
    await page.locator("#track-recovery").fill(initialRecovery);
    await page.getByRole("button", { name: /Terbitkan Token Baru/i }).click();

    await expect(
      page.getByText("Token Baru Diterbitkan (Simpan Sekarang)"),
    ).toBeVisible();
    await expect(page.getByText(rotatedToken)).toBeVisible();
    await expect(page.getByText(rotatedRecovery)).toBeVisible();
  });
});
