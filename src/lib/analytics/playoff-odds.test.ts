import { describe, expect, it } from "vitest";
import { bracketOrder, byeCount, playoffOdds } from "./playoff-odds";
import type { Game } from "./types";

const game = (week: number, h: number, a: number, hs: number, as: number): Game => ({
  season: 2026, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff: false, playoffTier: "NONE", decidedByTiebreak: false,
  homeLineupComplete: true, awayLineupComplete: true,
});

describe("playoff odds", () => {
  it("lays out a standard bracket", () => {
    expect(bracketOrder(4)).toEqual([1, 4, 2, 3]);
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(byeCount(6)).toBe(2);
    expect(byeCount(4)).toBe(0);
  });

  it("is certain when nothing is left to play, and sums to the field size", () => {
    const played = [game(1, 1, 2, 12000, 9000), game(1, 3, 4, 11000, 8000), game(2, 1, 3, 12500, 9000), game(2, 2, 4, 10000, 9500)];
    const odds = playoffOdds({ clubs: [1, 2, 3, 4], played, remaining: [], playoffTeams: 2, sims: 500 });
    const by = new Map(odds.map((o) => [o.clubId, o]));
    expect(by.get(1)!.playoffs).toBe(1);
    expect(by.get(1)!.inEveryRun).toBe(true);
    expect(by.get(4)!.outEveryRun).toBe(true);
    expect(odds.reduce((a, o) => a + o.playoffs, 0)).toBeCloseTo(2, 6);
    expect(odds.reduce((a, o) => a + o.title, 0)).toBeCloseTo(1, 6);
  });

  it("gives the same answer every time for the same data", () => {
    const played = [game(1, 1, 2, 12000, 9000), game(1, 3, 4, 11000, 10000)];
    const remaining = [{ week: 2, homeClubId: 1, awayClubId: 3 }, { week: 2, homeClubId: 2, awayClubId: 4 }];
    const a = playoffOdds({ clubs: [1, 2, 3, 4], played, remaining, playoffTeams: 2, sims: 2000 });
    const b = playoffOdds({ clubs: [1, 2, 3, 4], played, remaining, playoffTeams: 2, sims: 2000 });
    expect(a).toEqual(b);
    expect(a.find((o) => o.clubId === 1)!.playoffs).toBeGreaterThan(a.find((o) => o.clubId === 4)!.playoffs);
  });
});
