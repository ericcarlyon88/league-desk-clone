import { describe, expect, it } from "vitest";
import { closeGameRecords, gameRecords, streaks } from "./records";
import type { Game } from "./types";

const g = (season: number, week: number, h: number, a: number, hs: number, as: number, isPlayoff = false): Game => ({
  season, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff, playoffTier: isPlayoff ? "WINNERS_BRACKET" : "NONE",
  decidedByTiebreak: false, homeLineupComplete: true, awayLineupComplete: true,
});

describe("records", () => {
  const games = [g(2020, 1, 1, 2, 15000, 9000), g(2020, 2, 1, 2, 10050, 10000), g(2021, 1, 1, 2, 8000, 13000), g(2021, 2, 1, 2, 9000, 9500)];

  it("finds single-game records, each game once in margin lists", () => {
    const r = gameRecords(games, 3);
    expect(r.highScores[0]!.forCenti).toBe(15000);
    expect(r.blowouts[0]!.forCenti - r.blowouts[0]!.againstCenti).toBe(6000);
    expect(r.blowouts).toHaveLength(3);
    expect(r.closest[0]!.forCenti - r.closest[0]!.againstCenti).toBe(50);
    expect(r.highInLoss[0]!.forCenti).toBe(10000);
  });

  it("carries streaks across seasons for the same owner", () => {
    const owner = (_s: number, club: number) => club * 10;
    const s = streaks(games, owner, () => 14);
    const w = s.find((x) => x.ownerId === 10 && x.kind === "W")!;
    expect(w.length).toBe(2);
    const l = s.find((x) => x.ownerId === 10 && x.kind === "L")!;
    expect(l.length).toBe(2);
    expect(l.active).toBe(true);
  });

  it("counts close games under ten points", () => {
    const c = closeGameRecords(games, (_s, club) => club);
    expect(c.find((x) => x.ownerId === 1)).toEqual({ ownerId: 1, wins: 1, losses: 1 });
  });
});
