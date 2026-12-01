import { describe, expect, it } from "vitest";
import { splits } from "./splits";
import type { Game } from "./types";
import { wouldStartFor } from "@/lib/site/live";

const g = (week: number, h: number, a: number, hs: number, as: number, isPlayoff = false): Game => ({
  season: 2026, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff, playoffTier: null, decidedByTiebreak: false, homeLineupComplete: true, awayLineupComplete: true,
});

describe("splits", () => {
  it("counts home, away, division and out-of-division records, regular season only", () => {
    const div = (c: number) => (c <= 2 ? 0 : 1);
    const s = new Map(splits([g(1, 1, 2, 100, 90), g(2, 3, 1, 100, 90), g(3, 1, 3, 100, 100), g(15, 1, 2, 50, 90, true)], 14, div).map((x) => [x.clubId, x]));
    const one = s.get(1)!;
    expect(one.home).toEqual({ w: 1, l: 0, t: 1 });
    expect(one.away).toEqual({ w: 0, l: 1, t: 0 });
    expect(one.division).toEqual({ w: 1, l: 0, t: 0 });
    expect(one.outside).toEqual({ w: 0, l: 1, t: 1 });
  });
});

describe("waiver wire: would start for", () => {
  const rosters = { season: 2026, scoringPeriod: 12, teams: [
    { clubId: 1, projCenti: 0, players: [
      { playerId: 1, name: "Slow RB", position: "RB", slot: "RB", started: true, injury: null, projCenti: 500, acquired: null },
      { playerId: 2, name: "Good WR", position: "WR", slot: "FLEX", started: true, injury: null, projCenti: 1500, acquired: null },
    ] },
    { clubId: 2, projCenti: 0, players: [{ playerId: 3, name: "Star RB", position: "RB", slot: "RB", started: true, injury: null, projCenti: 2000, acquired: null }] },
  ] };
  it("suggests a free agent only where he beats the weakest starter he could replace", () => {
    const fa = { playerId: 9, name: "FA RB", position: "RB", projCenti: 1000, ownedPct: 40, injury: "ACTIVE", status: "free agent" as const };
    const up = wouldStartFor(fa, rosters);
    expect(up.map((u) => [u.clubId, u.replaces.name, u.gainCenti])).toEqual([[1, "Slow RB", 500]]);
    expect(wouldStartFor({ ...fa, injury: "OUT" }, rosters)).toEqual([]);
  });
});
