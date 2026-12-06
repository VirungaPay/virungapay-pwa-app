import { describe, expect, it } from "vitest";
import {
  linesMatchTotal,
  ROUNDUP_MAX_MINOR,
  suggestedRoundupMinor,
  sumLinesMinor,
} from "./impact-money";

describe("impact receipt lines", () => {
  it("sums lines to match tip total including platform fee", () => {
    const lines = [
      { amount_minor: 40000, recipient_type: "individual", label: "Tip to guide", category: "livelihoods" },
      { amount_minor: 900, recipient_type: "platform_fee", label: "Platform fee", category: "operations" },
    ];
    expect(sumLinesMinor(lines)).toBe(40900);
    expect(linesMatchTotal(lines, 40900)).toBe(true);
    expect(linesMatchTotal(lines, 40000)).toBe(false);
  });
});

describe("round-up suggestion", () => {
  it("caps and defaults within PLACEHOLDER max", () => {
    expect(suggestedRoundupMinor(40900)).toBe(100); // next thousand = 41000
    expect(suggestedRoundupMinor(40000)).toBe(1000); // already on thousand → default
    expect(suggestedRoundupMinor(100, 500)).toBe(500);
    expect(suggestedRoundupMinor(5000)).toBeLessThanOrEqual(ROUNDUP_MAX_MINOR);
  });
});
