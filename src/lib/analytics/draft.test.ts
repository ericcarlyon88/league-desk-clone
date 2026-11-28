import { describe, expect, it } from "vitest";
import { draftValue } from "./draft";

describe("draftValue", () => {
  const picks = [
    { overallPick: 1, round: 1, clubId: 1, playerId: 100 },
    { overallPick: 2, round: 1, clubId: 2, playerId: 200 },
    { overallPick: 3, round: 2, clubId: 2, playerId: 300 },
  ];
  const lines = [
    { scoringPeriod: 1, clubId: 1, playerId: 100, started: true, pointsCenti: 500 },
    { scoringPeriod: 1, clubId: 2, playerId: 300, started: true, pointsCenti: 2000 },
    { scoringPeriod: 2, clubId: 2, playerId: 300, started: false, pointsCenti: 9999 }, // bench: not counted
    { scoringPeriod: 15, clubId: 1, playerId: 100, started: true, pointsCenti: 9999 }, // playoffs: not counted
  ];

  it("ranks picks by started regular-season points for the drafting club", () => {
    const v = Object.fromEntries(draftValue(picks, lines, 14, new Set()).map((p) => [p.overallPick, p]));
    expect(v[3]).toMatchObject({ startedPointsCenti: 2000, valueRank: 1, surplus: 2 });
    expect(v[1]).toMatchObject({ startedPointsCenti: 500, valueRank: 2, surplus: -1 });
    expect(v[2]).toMatchObject({ startedPointsCenti: 0, valueRank: 3 });
  });

  it("leaves a pick unknown when its club has incomplete weeks", () => {
    const v = draftValue(picks, lines, 14, new Set([2]));
    expect(v.find((p) => p.overallPick === 3)).toMatchObject({ startedPointsCenti: null, valueRank: null });
  });
});
