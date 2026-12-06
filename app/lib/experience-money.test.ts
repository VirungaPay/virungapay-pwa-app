import { describe, expect, it } from "vitest";
import {
  EXPERIENCE_DISPLAY_USD_UGX_RATE,
  estimateChargeUgx,
  formatUgxApproxFromUsd,
  formatUsdMinor,
  usdMinorToUgx,
} from "./experience-money";

describe("experience money display", () => {
  it("formats USD minors", () => {
    expect(formatUsdMinor(5000)).toBe("$50.00");
    expect(formatUsdMinor(99)).toBe("$0.99");
  });

  it("converts USD to approx UGX at display rate", () => {
    expect(usdMinorToUgx(5000, 4000)).toBe(200000);
    expect(formatUgxApproxFromUsd(5000, 4000)).toBe("≈ UGX 200,000");
    expect(estimateChargeUgx(5000, EXPERIENCE_DISPLAY_USD_UGX_RATE)).toBe(
      usdMinorToUgx(5000, EXPERIENCE_DISPLAY_USD_UGX_RATE),
    );
  });

  it("uses locked rate string for charge estimate", () => {
    expect(estimateChargeUgx(2500, "3700")).toBe(92500);
  });
});
