import { describe, expect, it } from "vitest";
import { spreadLabels } from "./chart";
import { gamesBack } from "./divisions";

describe("spreadLabels", () => {
  it("keeps far-apart labels where they are", () => {
    expect(spreadLabels([20, 100, 200], 15, 0, 240)).toEqual([20, 100, 200]);
  });
  it("pushes overlapping labels at least the gap apart, in the same order", () => {
    const out = spreadLabels([50, 52, 51, 49], 15, 0, 240);
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(15);
    expect(out[3]).toBeLessThan(out[0]!);
  });
  it("stays inside the chart at the bottom", () => {
    const out = spreadLabels([230, 231, 232], 15, 0, 235);
    expect(Math.max(...out)).toBeLessThanOrEqual(235);
  });
});

describe("gamesBack", () => {
  it("is half the difference in wins minus losses", () => {
    expect(gamesBack({ wins: 7, losses: 4 }, { wins: 6, losses: 5 })).toBe(1);
    expect(gamesBack({ wins: 7, losses: 4 }, { wins: 6, losses: 4 })).toBe(0.5);
  });
});
