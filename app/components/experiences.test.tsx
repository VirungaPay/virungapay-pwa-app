import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CheckoutBalance, PriceRateBlock } from "./experiences";

describe("PriceRateBlock", () => {
  it("shows USD and approximate UGX", () => {
    const html = renderToStaticMarkup(<PriceRateBlock usdMinor={5000} rate={4000} />);
    expect(html).toContain("$50.00");
    expect(html).toContain("≈ UGX 200,000");
    expect(html).toContain('data-testid="price-rate"');
  });
});

describe("CheckoutBalance insufficient path", () => {
  it("hides top-up when balance covers charge", () => {
    const html = renderToStaticMarkup(
      <CheckoutBalance availableMinor={300000} chargeMinor={200000} onTopUp={() => undefined} />,
    );
    expect(html).toContain("Available balance");
    expect(html).not.toContain("Not enough available balance");
    expect(html).not.toContain('data-testid="booking-insufficient"');
  });

  it("shows insufficient CTA when charge exceeds available", () => {
    const html = renderToStaticMarkup(
      <CheckoutBalance availableMinor={1000} chargeMinor={200000} onTopUp={() => undefined} />,
    );
    expect(html).toContain("Not enough available balance for this booking.");
    expect(html).toContain('data-testid="booking-insufficient"');
    expect(html).toContain("Add money");
  });
});
