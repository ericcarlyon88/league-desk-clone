import { describe, expect, it } from "vitest";
import { game } from "@/lib/hardware/rules/fixture.test-helper";
import { POWER_WEIGHTS, powerRankings } from "./power";
import { leagueInfo } from "./league-info";

describe("power rankings", () => {
  // Week 1: 1 beats 2, 3 beats 4. Week 2: 1 beats 3, 2 beats 4 (club 1 is best, club 4 worst).
  const games = [game(1, 1, 2, 12000, 10000), game(1, 3, 4, 11000, 9000), game(2, 1, 3, 13000, 9500), game(2, 2, 4, 10050, 10000)];

  it("weights add up to 100%", () => {
    expect(POWER_WEIGHTS.reduce((a, w) => a + w.weight, 0)).toBeCloseTo(1);
  });

  it("puts the best team first with a score out of 100 and says why", () => {
    const r = powerRankings(games, 2);
    expect(r[0]!.clubId).toBe(1);
    expect(r[0]!.score).toBe(100);
    expect(r[r.length - 1]!.clubId).toBe(4);
    expect(r.every((x) => x.why.length > 0)).toBe(true);
  });

  it("shows movement since the week before", () => {
    const r = powerRankings(games, 2);
    expect(r.every((x) => x.move !== null)).toBe(true);
    expect(powerRankings(games, 1).every((x) => x.move === null)).toBe(true);
  });
});

describe("league info", () => {
  it("reads PPR scoring and the lineup from ESPN settings", () => {
    const info = leagueInfo(2026, {
      size: 10,
      scoringSettings: { matchupTieRule: "SLOT_POINTS", matchupTieRuleBy: 20, playoffMatchupTieRule: "NONE", scoringItems: [{ statId: 53, points: 1 }, { statId: 4, points: 6 }, { statId: 99, points: 0, pointsOverrides: { "16": 1 } }] },
      rosterSettings: { lineupSlotCounts: { "0": 1, "2": 2, "20": 6 } },
    })!;
    expect(info.ppr).toBe(true);
    expect(info.scoring.find((g) => g.group === "Defense")!.rows[0]).toEqual({ label: "Sack", points: 1 });
    expect(info.lineup).toEqual([{ slot: "QB", count: 1 }, { slot: "RB", count: 2 }, { slot: "Bench", count: 6 }]);
    expect(info.tieRule).toMatch(/bench points/);
  });
});
