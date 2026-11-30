import { describe, expect, it } from "vitest";
import { simulate } from "./playoff-odds";
import { keyGames } from "./key-games";
import type { Game } from "./types";

const g = (week: number, h: number, a: number, hs: number, as: number): Game => ({
  season: 2026, matchupPeriod: week, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
  winner: hs > as ? "home" : "away", isPlayoff: false, playoffTier: "NONE", decidedByTiebreak: false, homeLineupComplete: true, awayLineupComplete: true,
});

describe("key playoff games", () => {
  // Six teams, two playoff spots. 1 and 2 are far ahead; 3 and 4 are level on the bubble; 5 and 6 are out of it.
  const clubs = [1, 2, 3, 4, 5, 6];
  const played: Game[] = [];
  let wk = 1;
  for (let i = 0; i < 4; i++, wk++) {
    played.push(g(wk, 1, 5, 14000, 9000), g(wk, 2, 6, 14000, 9000), g(wk, 3, 4, i % 2 ? 11000 : 10900, i % 2 ? 10900 : 11000));
  }
  const remaining = [
    { week: 5, homeClubId: 3, awayClubId: 4 },
    { week: 5, homeClubId: 1, awayClubId: 2 },
    { week: 5, homeClubId: 5, awayClubId: 6 },
  ];
  const standings = clubs.map((c) => {
    const w = played.filter((x) => (x.homeClubId === c && x.winner === "home") || (x.awayClubId === c && x.winner === "away")).length;
    const games = played.filter((x) => x.homeClubId === c || x.awayClubId === c).length;
    return { clubId: c, wins: w, losses: games - w, ties: 0, pfCenti: 0 };
  });
  const sim = simulate({ clubs, played, remaining, playoffTeams: 3, sims: 4000 });
  const keys = keyGames({ games: sim.games, odds: sim.teams, standings, playoffTeams: 3, nameOf: (c) => `Team ${c}` });

  it("finds the bubble game as the key game, and the meaningless game as nothing", () => {
    const bubble = keys.find((k) => k.homeClubId === 3)!;
    const dead = keys.find((k) => k.homeClubId === 5)!;
    expect(bubble.level).toBe("key");
    expect(bubble.rankInWeek).toBe(1);
    expect(bubble.swing).toBeGreaterThan(dead.swing);
    expect(dead.level).toBeNull();
  });

  it("explains the stakes for both teams in plain sentences", () => {
    const bubble = keys.find((k) => k.homeClubId === 3)!;
    expect(bubble.reasons[0]).toMatch(/percentage points/);
    expect(bubble.reasons.some((r) => r.startsWith("Team 3:"))).toBe(true);
    expect(bubble.reasons.some((r) => r.startsWith("Team 4:"))).toBe(true);
    const [h, a] = bubble.sides;
    expect(h.ifWin.playoffs).toBeGreaterThan(h.ifLose.playoffs);
    expect(a.ifWin.playoffs).toBeGreaterThan(a.ifLose.playoffs);
    expect(h.winProb + a.winProb).toBeCloseTo(1, 6);
  });

  it("scenario chances still add up to the playoff field", () => {
    for (const gi of sim.games) {
      expect(gi.ifHome.reduce((s, x) => s + x.playoffs, 0)).toBeCloseTo(3, 6);
      expect(gi.ifAway.reduce((s, x) => s + x.playoffs, 0)).toBeCloseTo(3, 6);
    }
  });
});
