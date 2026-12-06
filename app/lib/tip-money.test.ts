import { describe, expect, it } from "vitest";
import { feeMinor, parseUgxInput, totalMinor, availableMinorFromBalance } from "./tip-money";

describe("tip money", () => {
  it("computes flat + bps fee", () => {
    expect(feeMinor(40000)).toBe(900);
    expect(totalMinor(40000)).toBe(40900);
  });

  it("parses ugx input", () => {
    expect(parseUgxInput("40,000")).toBe(40000);
    expect(parseUgxInput("")).toBeNull();
  });

  it("reads available minor from balance string", () => {
    expect(availableMinorFromBalance("25000.00")).toBe(25000);
  });
});
