import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TipTotals } from "./pay-and-tip";

describe("TipTotals", () => {
  it("shows fee and total", () => {
    const html = renderToStaticMarkup(<TipTotals amountMinor={40000} availableMinor={100000} />);
    expect(html).toContain("UGX 900");
    expect(html).toContain("UGX 40,900");
    expect(html).not.toContain("Not enough balance");
  });

  it("shows insufficient balance path", () => {
    const html = renderToStaticMarkup(<TipTotals amountMinor={40000} availableMinor={1000} />);
    expect(html).toContain("Not enough balance for this tip.");
    expect(html).toContain('data-testid="tip-insufficient"');
  });
});
