import { describe, expect, it } from "vitest";
import { formatCenti, toCenti } from "./points";

describe("points", () => {
  it("rounds ESPN floats to exact hundredths", () => {
    expect(toCenti(145.76000000000002)).toBe(14576);
    expect(toCenti(1.005)).toBe(101);
    expect(toCenti(99.999)).toBe(10000);
    expect(toCenti(0)).toBe(0);
    expect(toCenti(-2.5)).toBe(-250);
  });
  it("formats with two decimals", () => {
    expect(formatCenti(14575)).toBe("145.75");
    expect(formatCenti(5)).toBe("0.05");
    expect(formatCenti(-250)).toBe("-2.50");
  });
  it("rejects non-numbers", () => {
    expect(() => toCenti(Number.NaN)).toThrow();
  });
});
