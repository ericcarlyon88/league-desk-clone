import { describe, expect, it } from "vitest";
import { rankings, type Holding } from "./holdings";

const h = (ownerId: number, awardId: string, points: number): Holding => ({ ownerId, awardId, points, season: 2025 }) as unknown as Holding;

describe("rankings", () => {
  // Owner 1: one Champs Cup (100). Owner 2: three small awards (3 each).
  const list = [h(1, "the-champs-cup", 100), h(2, "big-number", 3), h(2, "big-number", 3), h(2, "gameball", 3)];

  it("ranks by Hardware Score by default", () => {
    expect(rankings(list).map((r) => r.ownerId)).toEqual([1, 2]);
  });

  it("ranks by trophies held when the score is private", () => {
    expect(rankings(list, undefined, "count").map((r) => [r.ownerId, r.rank])).toEqual([[2, 1], [1, 2]]);
  });

  it("breaks trophy-count ties by Champs Cups", () => {
    const tied = [h(1, "the-champs-cup", 100), h(2, "big-number", 3)];
    expect(rankings(tied, undefined, "count").map((r) => r.ownerId)).toEqual([1, 2]);
  });
});
