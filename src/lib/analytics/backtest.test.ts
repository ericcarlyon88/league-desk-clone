import { describe, expect, it } from "vitest";
import { backtestSeason, calibrate } from "./backtest";
import type { Game } from "./types";

const game = (week: number, h: number, a: number, hs: number, as: number): Game => ({
  season: 2020, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff: false, playoffTier: "NONE", decidedByTiebreak: false,
  homeLineupComplete: true, awayLineupComplete: true,
});

describe("calibrate", () => {
  it("scores perfect forecasts at zero and counts sure-but-wrong", () => {
    const c = calibrate([{ p: 1, hit: true }, { p: 0, hit: false }, { p: 1, hit: false }]);
    expect(c.n).toBe(3);
    expect(c.sure).toBe(3);
    expect(c.sureButWrong).toBe(1);
    expect(c.brier).toBeCloseTo(1 / 3, 9);
  });

  it("puts forecasts in bins with their hit rate", () => {
    const pairs = [...Array(10)].map((_, i) => ({ p: 0.75, hit: i < 7 }));
    const c = calibrate(pairs);
    expect(c.bins).toHaveLength(1);
    expect(c.bins[0]!.meanForecast).toBeCloseTo(0.75, 9);
    expect(c.bins[0]!.hitRate).toBeCloseTo(0.7, 9);
  });

  it("gives no skill to always forecasting the base rate", () => {
    const c = calibrate([{ p: 0.5, hit: true }, { p: 0.5, hit: false }]);
    expect(c.skill).toBeCloseTo(0, 9);
  });
});

describe("backtestSeason", () => {
  it("uses only games up to each week and judges against the final seeds", () => {
    // Club 1 wins every week, club 4 loses every week.
    const games: Game[] = [];
    for (let w = 1; w <= 4; w++) {
      games.push(game(w, 1, w % 2 ? 2 : 3, 15000, 9000));
      games.push(game(w, w % 2 ? 3 : 2, 4, 11000, 8000));
    }
    const f = backtestSeason(
      { year: 2020, clubs: [1, 2, 3, 4], regularWeeks: 4, playoffTeams: 2, games, seedOf: new Map([[1, 1], [2, 2], [3, null], [4, null]]), championClubId: 1 },
      { fromWeek: 2, sims: 500 },
    );
    expect(new Set(f.map((x) => x.afterWeek))).toEqual(new Set([2, 3]));
    expect(f).toHaveLength(8);
    const one = f.find((x) => x.clubId === 1 && x.afterWeek === 3)!;
    expect(one.madePlayoffs && one.wonTitle).toBe(true);
    expect(one.playoffs).toBeGreaterThan(f.find((x) => x.clubId === 4 && x.afterWeek === 3)!.playoffs);
  });
});
