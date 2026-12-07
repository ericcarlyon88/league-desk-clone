import { describe, expect, it } from "vitest";
import type { Game } from "@/lib/analytics/types";
import {
  anyIncomplete,
  everySideComplete,
  gameSides,
  hasBench,
  hasGaps,
  hasPlayerData,
  incompleteClubs,
  incompleteCount,
  incompleteWeeks,
  lineupStatus,
  playerPointsUsable,
  sideStatus,
  statCorrection,
  statCorrections,
  usableLines,
} from "./lineup-status";

const game = (week: number, home: number, away: number | null, h: boolean | null, a: boolean | null): Game =>
  ({
    season: 2016, matchupPeriod: week, homeClubId: home, awayClubId: away, homePointsCenti: 10000, awayPointsCenti: 9000,
    winner: "home", isPlayoff: false, playoffTier: null, decidedByTiebreak: false, homeLineupComplete: h, awayLineupComplete: a,
  }) as Game;

describe("lineup status", () => {
  it("reads the stored flag as three statuses", () => {
    expect(lineupStatus(true)).toBe("complete");
    expect(lineupStatus(false)).toBe("incomplete");
    expect(lineupStatus(null)).toBe("no-player-data");
    expect(lineupStatus(undefined)).toBe("no-player-data");
  });

  it("lets only complete sides' player points be used", () => {
    expect(playerPointsUsable("complete")).toBe(true);
    expect(playerPointsUsable("incomplete")).toBe(false);
    expect(playerPointsUsable("no-player-data")).toBe(false);
  });

  it("finds each club's side, and treats a club not in the game as having no data", () => {
    const g = game(3, 1, 2, true, false);
    expect(sideStatus(g, 1)).toBe("complete");
    expect(sideStatus(g, 2)).toBe("incomplete");
    expect(sideStatus(g, 7)).toBe("no-player-data");
    expect(sideStatus(g, null)).toBe("no-player-data");
  });

  it("gives a bye one side", () => {
    expect(gameSides(game(4, 5, null, true, null))).toEqual([{ clubId: 5, week: 4, status: "complete" }]);
  });

  const season = [game(1, 1, 2, true, true), game(1, 3, 4, false, true), game(2, 1, 3, true, false), game(2, 2, 4, true, true)];

  it("lists incomplete clubs, weeks and counts", () => {
    expect(anyIncomplete(season)).toBe(true);
    expect([...incompleteClubs(season)].sort()).toEqual([3]);
    expect([...incompleteWeeks(season)].sort()).toEqual([1, 2]);
    expect(incompleteCount(season, 3)).toBe(2);
    expect(incompleteCount(season, 1)).toBe(0);
    expect(anyIncomplete([season[0]!, season[3]!])).toBe(false);
  });

  it("needs every side complete before comparing totals, and a missing-data side doesn't count as complete", () => {
    expect(everySideComplete(season)).toBe(false);
    expect(everySideComplete([season[0]!, season[3]!])).toBe(true);
    const noData = [game(1, 1, 2, null, null)];
    expect(everySideComplete(noData)).toBe(false);
    expect(anyIncomplete(noData)).toBe(false);
  });

  it("drops the player lines of incomplete and no-data sides", () => {
    const lines = [
      { w: 1, c: 1, p: 11 }, { w: 1, c: 3, p: 31 }, { w: 1, c: 4, p: 41 },
      { w: 2, c: 3, p: 32 }, { w: 2, c: 1, p: 12 }, { w: 9, c: 1, p: 19 },
    ];
    const kept = usableLines(lines, season, (l) => l.w, (l) => l.c).map((l) => l.p);
    // Club 3 is incomplete in weeks 1 and 2; week 9 has no game.
    expect(kept).toEqual([11, 41, 12]);
    expect(usableLines(lines, [game(1, 1, 2, null, null)], (l) => l.w, (l) => l.c)).toEqual([]);
  });
});

describe("lineup coverage", () => {
  it("reads a season or a bare coverage value", () => {
    expect(hasPlayerData({ lineupCoverage: "full" })).toBe(true);
    expect(hasPlayerData("partial")).toBe(true);
    expect(hasPlayerData("starters")).toBe(true);
    expect(hasPlayerData("none")).toBe(false);
    expect(hasPlayerData(null)).toBe(false);
    expect(hasPlayerData(undefined)).toBe(false);
    expect(hasBench({ lineupCoverage: "full" })).toBe(true);
    expect(hasBench("starters")).toBe(false);
    expect(hasGaps("partial")).toBe(true);
    expect(hasGaps({ lineupCoverage: "full" })).toBe(false);
  });
});

describe("stat corrections", () => {
  const g = { ...game(14, 4, 13, true, true), season: 2021, homeStatCorrectionCenti: 600, awayStatCorrectionCenti: null };
  it("shows a complete side's correction and nothing for the other side", () => {
    expect(statCorrection(g, 4)).toBe(600);
    expect(statCorrection(g, 13)).toBeNull();
    expect(statCorrections([g])).toEqual([{ season: 2021, week: 14, clubId: 4, correctionCenti: 600 }]);
  });
  it("never shows one for a side whose lineup isn't complete", () => {
    expect(statCorrection({ ...g, homeLineupComplete: false }, 4)).toBeNull();
    expect(statCorrection({ ...g, homeLineupComplete: null }, 4)).toBeNull();
  });
  it("has none for games stored before the columns existed", () => {
    expect(statCorrections([game(1, 1, 2, true, true)])).toEqual([]);
  });
});