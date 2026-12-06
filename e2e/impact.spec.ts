import { test, expect } from "@playwright/test";

test("tip → open receipt → open impact page", async ({ page }) => {
  const receipt = {
    id: "receipt-1",
    user_id: "u1",
    source_type: "tip",
    source_id: "tip-1",
    reference: "TIP-20260101-TEST0001",
    currency: "UGX",
    total_minor: 40900,
    issued_at: new Date().toISOString(),
    status: "issued",
    created_at: new Date().toISOString(),
    lines: [
      {
        id: "l1",
        recipient_type: "individual",
        label: "Tip to guide",
        category: "livelihoods",
        amount_minor: 40000,
        currency: "UGX",
        sort_order: 0,
      },
      {
        id: "l2",
        recipient_type: "platform_fee",
        label: "Platform fee",
        category: "operations",
        amount_minor: 900,
        currency: "UGX",
        sort_order: 1,
      },
    ],
  };

  await page.route(/\/v1\/guide/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [] }),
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
      body: JSON.stringify({
        wallets: [{ id: "w1", currency: "UGX", balance: "100000.00", is_default: true }],
      }),
    });
  });

  await page.route(/\/v1\/impact\/projects/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "proj-1",
            name: "Bwindi community livelihoods",
            description: "Demo",
            partner_org: "Demo",
            region: "Bwindi",
            status: "active",
            image_url: "",
            updates: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
      }),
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
          status: "sent",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
  });

  await page.route(/\/v1\/receipts/, async (route) => {
    const url = route.request().url();
    if (url.includes("/receipts/receipt-1")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(receipt) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [receipt] }),
    });
  });

  await page.route(/\/v1\/impact\/summary/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        currency: "UGX",
        total_minor: 40900,
        by_category: { livelihoods: 40000, operations: 900 },
        by_recipient_type: { individual: 40000, platform_fee: 900 },
        local_people_paid: 1,
        share_to_individuals_bps: 9569,
        project_names: ["Bwindi community livelihoods"],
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
  await page.getByRole("button", { name: /Scan a tip code/i }).click();
  await page.getByLabel(/Enter tip code/i).fill("testtokenabcdef12");
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/v1/payees/resolve"), { timeout: 15_000 }),
    page.getByTestId("tip-lookup").click(),
  ]);
  await expect(page.getByText("Okello Guide")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel(/Custom amount/i).fill("40000");
  await page.getByRole("button", { name: /Send tip/i }).click();
  await expect(page.getByText(/Tip sent|Tip is on the way/i)).toBeVisible({ timeout: 15_000 });

  await page.getByTestId("view-impact-receipt").click();
  await expect(page.getByTestId("receipt-reference")).toContainText(/TIP-/i, { timeout: 15_000 });
  await expect(page.getByTestId("receipt-total")).toContainText(/40[,.]?900/);

  await page.goto("/impact");
  await expect(page.getByRole("heading", { name: /Trip impact/i })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Estimated spent locally/i)).toBeVisible();
  await expect(page.getByTestId("impact-individuals-line")).toBeVisible();
});
