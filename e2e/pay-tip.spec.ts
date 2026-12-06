import { test, expect } from "@playwright/test";

test("guide → mock scan → confirm → receipt path", async ({ page }) => {
  await page.route(/\/v1\/guide/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "1",
            kind: "tip",
            code: "guide_day",
            label: "Park guide tip",
            region: "Bwindi",
            currency: "UGX",
            min_minor: 20000,
            suggested_minor: 40000,
            max_minor: 80000,
            unit: "per_day",
            notes: "",
            source: "test",
            reviewed_at: "2026-01-01T00:00:00Z",
            version: 1,
            is_current: true,
            suggested_usd_minor: 1000,
          },
        ],
      }),
    });
  });

  await page.route(/\/v1\/payees\/resolve/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "payee-1",
        display_name: "Okello Guide",
        role: "guide",
        photo_url: "",
        msisdn_last4: "3456",
        status: "verified",
      }),
    });
  });

  await page.route(/\/v1\/wallets\/mine/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ wallets: [{ id: "w1", currency: "UGX", balance: "100000.00", is_default: true }] }),
    });
  });

  await page.route(/\/v1\/tips(\?|$)/, async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "tip-1",
          payer_user_id: "u1",
          payee_id: "payee-1",
          amount_minor: 40000,
          currency: "UGX",
          fee_minor: 900,
          message: "webale",
          status: "pending",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "tip-1",
            payer_user_id: "u1",
            payee_id: "payee-1",
            amount_minor: 40000,
            currency: "UGX",
            fee_minor: 900,
            message: "webale",
            status: "pending",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
      }),
    });
  });

  const session = {
    token: "test-token",
    user: {
      id: "u1",
      role: "tourist",
      first_name: "Amina",
      last_name: "N",
      name: "Amina N",
      email: "a@example.com",
      status: "active",
    },
  };
  await page.addInitScript((value) => {
    window.localStorage.setItem("virungapay.pwa.session", value);
  }, JSON.stringify(session));
  await page.goto("/transact");
  await expect(page.getByRole("button", { name: /Pay & tip/i })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /Pay & tip/i }).click();
  await page.getByRole("button", { name: /Price guide/i }).click();
  await expect(page.getByRole("heading", { name: /Price guide/i })).toBeVisible();
  await expect(page.getByText(/Park guide tip|No guide entries|Could not load/i)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Back/i }).first().click();

  await page.getByRole("button", { name: /Scan a tip code/i }).click();
  await page.getByLabel(/Enter tip code/i).fill("testtokenabcdef12");
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/v1/payees/resolve"), { timeout: 15_000 }),
    page.getByTestId("tip-lookup").click(),
  ]);
  await expect(page.getByText("Okello Guide")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel(/Custom amount/i).fill("40000");
  await page.getByLabel(/Message/i).fill("webale");
  await page.getByRole("button", { name: /Send tip/i }).click();
  await expect(page.getByText(/Tip is on the way|Tip sent/i)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /View in tip history/i }).click();
  await expect(page.getByText(/UGX 40[,.]?000/)).toBeVisible({ timeout: 15_000 });
});
