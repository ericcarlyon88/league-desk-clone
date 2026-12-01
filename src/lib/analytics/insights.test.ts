import { describe, expect, it } from "vitest";
import { gotAway, longestRun, loyalty, perfectStandings, powerHistory, scheduleSwap, swapWeeks, tradeReport } from "./insights";
import type { Game } from "./types";
import type { PlayerLine } from "./players";

const game = (week: number, h: number, a: number, hs: number, as: number): Game => ({
  season: 2024, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff: false, playoffTier: "NONE", decidedByTiebreak: false,
  homeLineupComplete: true, awayLineupComplete: true,
});

// Four clubs, two weeks. Week 1: 1 beats 2 (100-90), 3 beats 4 (80-70). Week 2: 1 beats 3 (110-60), 4 beats 2 (95-85).
const games = [game(1, 1, 2, 10000, 9000), game(1, 3, 4, 8000, 7000), game(2, 1, 3, 11000, 6000), game(2, 4, 2, 9500, 8500)];
const clubs = [1, 2, 3, 4];

describe("scheduleSwap", () => {
  const m = scheduleSwap(games, 2, clubs);
  it("puts each club's real record on the diagonal", () => {
    expect(m.get(1)!.get(1)).toEqual({ w: 2, l: 0, t: 0 });
    expect(m.get(2)!.get(2)).toEqual({ w: 0, l: 2, t: 0 });
  });
  it("plays A's scores against B's opponents, and against B where B played A", () => {
    // Club 2 with club 3's schedule: week 1 vs 4 (90 v 70 W), week 2 vs 1 (85 v 110 L).
    expect(m.get(2)!.get(3)).toEqual({ w: 1, l: 1, t: 0 });
    // Club 2 with club 1's schedule: week 1 club 1 played 2 itself -> 2 meets 1 (90 v 100 L); week 2 vs 3 (85 v 60 W).
    expect(m.get(2)!.get(1)).toEqual({ w: 1, l: 1, t: 0 });
    expect(swapWeeks(games, 2, 2, 1)).toEqual([{ week: 1, foe: 1, us: 9000, them: 10000 }, { week: 2, foe: 3, us: 8500, them: 6000 }]);
  });
});

describe("powerHistory", () => {
  it("ranks by all-play to date each week", () => {
    const p = powerHistory(games, 2, clubs);
    expect(p.weeks).toEqual([1, 2]);
    expect(p.ranks.get(1)).toEqual([1, 1]);
    // Week 1 all-play: 2 (90) beats 3 and 4 -> 2nd; after week 2 club 4 (70, 95) and club 2 (90, 85) are both 3-3: 2 has more points.
    expect(p.ranks.get(2)).toEqual([2, 2]);
    expect(p.ranks.get(3)![1]).toBe(4);
  });
});

describe("perfectStandings", () => {
  it("counts the losses a best lineup would have won, for one side and for everyone", () => {
    // Club 2's best lineup in week 1 was 105: it would have beaten club 1's 100.
    const best = (w: number, c: number) => (w === 1 && c === 2 ? 10500 : w === 1 && c === 1 ? 10800 : null);
    const rows = perfectStandings(games, 2, clubs, best);
    const two = rows.find((r) => r.clubId === 2)!;
    expect(two.asPlayed).toEqual({ w: 0, l: 2, t: 0 });
    expect(two.youPerfect).toEqual({ w: 1, l: 1, t: 0 });
    expect(two.costly).toEqual([{ week: 1, opp: 1, us: 9000, best: 10500, them: 10000 }]);
    // With everyone perfect, club 1 scores 108 and still wins.
    expect(two.allPerfect).toEqual({ w: 0, l: 2, t: 0 });
    expect(two.benchLost).toBe(1500);
  });
});

const line = (season: number, week: number, clubId: number, playerId: number, started: boolean, pts: number): PlayerLine => ({ season, week, clubId, playerId, slot: started ? "RB" : "BE", started, pointsCenti: pts, projectedCenti: null });
const all = () => "regular" as const;

describe("tradeReport", () => {
  it("credits each side with its new players' started points from the trade week on", () => {
    const lines = [line(2024, 3, 1, 50, true, 2000), line(2024, 5, 2, 50, true, 1500), line(2024, 6, 2, 50, false, 900), line(2024, 5, 1, 60, true, 800)];
    const [t] = tradeReport([{ id: "x", season: 2024, week: 4, items: [{ playerId: 50, fromClubId: 1, toClubId: 2 }, { playerId: 60, fromClubId: 2, toClubId: 1 }] }], lines, all);
    expect(t!.sides.find((s) => s.clubId === 2)!.startedCenti).toBe(1500);
    expect(t!.sides.find((s) => s.clubId === 1)!.startedCenti).toBe(800);
    expect(t!.winner).toBe(2);
    expect(t!.margin).toBe(700);
  });
});

describe("gotAway", () => {
  it("counts a dropped player's starts for other clubs after the drop, never for the dropping club", () => {
    const lines = [line(2024, 2, 1, 70, true, 500), line(2024, 4, 3, 70, true, 2500), line(2024, 6, 1, 70, true, 900), line(2025, 1, 3, 70, true, 3000)];
    const [g] = gotAway([{ season: 2024, week: 3, playerId: 70, fromClubId: 1 }], lines, all);
    expect(g).toMatchObject({ startedCenti: 2500, starts: 1, byClubs: [3] });
  });
});

describe("loyalty", () => {
  it("counts seasons per player and owner, and the longest unbroken run", () => {
    const lines = [line(2020, 1, 1, 9, true, 100), line(2021, 1, 1, 9, false, 50), line(2023, 1, 1, 9, true, 200)];
    const [r] = loyalty(lines, all, () => 7);
    expect(r).toMatchObject({ ownerId: 7, seasons: [2020, 2021, 2023], starts: 2, startedCenti: 300 });
    expect(longestRun(r!.seasons)).toBe(2);
  });
});
