import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReceiptLines, RoundUpToggle } from "./impact-receipt";
import type { ImpactReceipt } from "../lib/api";

const sampleReceipt: ImpactReceipt = {
  id: "r1",
  user_id: "u1",
  source_type: "tip",
  source_id: "tip-1",
  reference: "TIP-20260101-ABCDEF12",
  currency: "UGX",
  total_minor: 40900,
  issued_at: "2026-01-01T12:00:00Z",
  status: "issued",
  created_at: "2026-01-01T12:00:00Z",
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

describe("ReceiptLines", () => {
  it("renders lines whose amounts sum to the receipt total", () => {
    const html = renderToStaticMarkup(<ReceiptLines receipt={sampleReceipt} />);
    expect(html).toContain("Tip to guide");
    expect(html).toContain("Platform fee");
    expect(html).toContain("UGX 40,900");
    expect(html).toContain('data-testid="receipt-fee-line"');
    expect(html).not.toContain("do not match");
  });
});

describe("RoundUpToggle", () => {
  it("is unchecked by default and shows project amount", () => {
    const html = renderToStaticMarkup(
      <RoundUpToggle
        enabled={false}
        amountMinor={1000}
        projectName="Bwindi community livelihoods"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain("Round up and donate");
    expect(html).toContain("Bwindi community livelihoods");
    expect(html).toContain("UGX 1,000");
    expect(html).toContain('data-testid="roundup-toggle"');
    expect(html).not.toContain("checked=");
  });
});
