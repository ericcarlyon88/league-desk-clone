import { describe, expect, it } from "vitest";
import { seasonStats } from "./season";
import type { Game } from "./types";

const g = (week: number, home: number, away: number, hp: number, ap: number, extra: Partial<Game> = {}): Game => ({
  season: 2025, matchupPeriod: week, homeClubId: home, awayClubId: away, homePointsCenti: hp, awayPointsCenti: ap,
  winner: hp > ap ? "home" : hp < ap ? "away" : "tie", isPlayoff: false, playoffTier: null, decidedByTiebreak: false,
  homeLineupComplete: true, awayLineupComplete: true, ...extra,
});

describe("seasonStats", () => {
  // 4 clubs, 2 weeks. Week 1 scores: 1=100, 2=90, 3=80, 4=70. Week 2: 1=60, 3=60 (tie), 2=110, 4=50.
  const games = [g(1, 1, 2, 10000, 9000), g(1, 3, 4, 8000, 7000), g(2, 1, 3, 6000, 6000), g(2, 2, 4, 11000, 5000),
    g(3, 1, 2, 1, 0, { isPlayoff: true })];
  const by = Object.fromEntries(seasonStats(games, 2).map((s) => [s.clubId, s]));

  it("counts the record and points from regular-season games only", () => {
    expect(by[1]).toMatchObject({ wins: 1, losses: 0, ties: 1, pointsForCenti: 16000, pointsAgainstCenti: 15000 });
    expect(by[2]).toMatchObject({ wins: 1, losses: 1, ties: 0, pointsForCenti: 20000 });
  });

  it("computes all-play and expected wins", () => {
    // Club 1: week 1 beat 3 of 3; week 2 beat club 4, tied club 3, lost to club 2.
    expect(by[1]).toMatchObject({ allPlayWins: 4, allPlayLosses: 1, allPlayTies: 1 });
    // Expected: 3/3 + (2*1 + 1)/(2*3) = 1 + 0.5 = 1.5 → luck = 1.5 actual (1 win + half a tie) − 1.5 = 0
    expect(by[1]!.expectedWinsMilli).toBe(1500);
    expect(by[1]!.luckMilli).toBe(0);
    // Club 4 lost both, scored lowest both weeks: expected 0.
    expect(by[4]).toMatchObject({ expectedWinsMilli: 0, bottomScoreWeeks: 2, luckMilli: 0 });
  });

  it("reports consistency stats", () => {
    expect(by[2]).toMatchObject({ weeks: 2, highCenti: 11000, lowCenti: 9000, meanCenti: 10000, medianCenti: 10000, stdevCenti: 1000, topScoreWeeks: 1 });
  });

  it("counts tiebreak wins", () => {
    const tb = [g(1, 1, 2, 5000, 5000, { winner: "home", decidedByTiebreak: true })];
    const s = Object.fromEntries(seasonStats(tb, 1).map((x) => [x.clubId, x]));
    expect(s[1]).toMatchObject({ wins: 1, tiebreakWins: 1, allPlayTies: 1 });
    expect(s[2]).toMatchObject({ losses: 1 });
  });
});
