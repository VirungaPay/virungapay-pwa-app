import { test, expect } from "@playwright/test";

const experience = {
  id: "exp-1",
  supplier_id: "sup-1",
  title: "Forest canopy walk",
  slug: "forest-canopy-walk",
  summary: "Half day in the canopy",
  description: "Guided walk",
  region: "Bwindi",
  category: "nature",
  duration_minutes: 180,
  price_minor: 5000,
  price_currency: "USD",
  max_party_size: 6,
  includes: ["guide", "water"],
  cancellation_policy: "moderate",
  status: "published",
  commission_bps: 1000,
  media: [],
  created_at: new Date().toISOString(),
  supplier: {
    id: "sup-1",
    name: "Bwindi Walks Ltd",
    licence_number: "LIC-100",
    contact_name: "Ada",
    contact_email: "ops@test",
    payout_currency: "USD",
    status: "active",
  },
  next_slots: [
    {
      id: "slot-1",
      experience_id: "exp-1",
      starts_at: new Date(Date.now() + 10 * 24 * 3600_000).toISOString(),
      capacity: 4,
      booked_count: 0,
      remaining: 4,
    },
  ],
};

const booking = {
  id: "book-1",
  user_id: "u1",
  experience_id: "exp-1",
  slot_id: "slot-1",
  party_size: 1,
  status: "confirmed",
  reference: "VX-ABC123",
  price_total_minor: 5000,
  price_currency: "USD",
  charged_minor: 185000,
  charged_currency: "UGX",
  fx_rate: "3700",
  fx_rate_source: "simulated",
  commission_minor: 0,
  supplier_payable_minor: 0,
  refunded_minor: 0,
  fx_risk_bearer: "supplier_usd_fixed",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  experience,
  slot: experience.next_slots[0],
};

test("browse → book → confirmation → cancel", async ({ page }) => {
  await page.route(/\/v1\/experiences(\?|$)/, async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [experience], total: 1, page: 1, page_size: 10 }),
    });
  });

  await page.route(/\/v1\/experiences\/forest-canopy-walk$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(experience),
    });
  });

  await page.route(/\/v1\/wallets\/mine/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ wallets: [{ id: "w1", currency: "UGX", balance: "500000.00", is_default: true }] }),
    });
  });

  await page.route(/\/v1\/bookings$/, async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().headers()["idempotency-key"]).toBeTruthy();
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(booking),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [booking] }),
    });
  });

  await page.route(/\/v1\/bookings\/book-1\/cancel-preview$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        booking_id: "book-1",
        cancellation_policy: "moderate",
        refundable_minor: 185000,
        refund_currency: "UGX",
        refund_fraction_bps: 10000,
        hours_until_start: 240,
        can_cancel: true,
      }),
    });
  });

  await page.route(/\/v1\/bookings\/book-1\/cancel$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...booking, status: "cancelled", refunded_minor: 185000 }),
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

  await page.goto("/wallets");
  await expect(page.getByRole("heading", { name: /Experiences/i })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("experience-card")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("experience-card").click();
  await expect(page.getByRole("heading", { name: /Forest canopy walk/i })).toBeVisible();
  await page.getByRole("button", { name: /Continue to checkout/i }).click();
  await expect(page.getByRole("heading", { name: /Checkout/i })).toBeVisible();
  await page.getByTestId("book-submit").click();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/VX-ABC123/)).toBeVisible();

  await page.getByRole("button", { name: /My trips/i }).click();
  await expect(page.getByRole("heading", { name: /My trips/i })).toBeVisible();
  await page.getByRole("button", { name: /Forest canopy walk|VX-ABC123/i }).first().click();
  await page.getByTestId("cancel-start").click();
  await expect(page.getByTestId("cancel-preview")).toBeVisible();
  await expect(page.getByText(/UGX 185,000/)).toBeVisible();
  await page.getByRole("button", { name: /Confirm cancellation/i }).click();
  await expect(page.getByText(/Cancelled/i)).toBeVisible({ timeout: 10_000 });
});
