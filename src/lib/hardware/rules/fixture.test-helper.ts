/** Tiny hand-built seasons for the rule tests. */
import type { Game } from "@/lib/analytics/types";
import type { Ctx, Line, SeasonCtx } from "./types";

export function game(week: number, home: number, away: number, hs: number, as: number, extra: Partial<Game> = {}): Game {
  return {
    season: 2020, matchupPeriod: week, homeClubId: home, awayClubId: away, homePointsCenti: hs, awayPointsCenti: as,
    winner: hs > as ? "home" : hs < as ? "away" : "tie", isPlayoff: false, playoffTier: "NONE", decidedByTiebreak: false,
    homeLineupComplete: true, awayLineupComplete: true, ...extra,
  };
}

export function season(over: Partial<SeasonCtx> = {}): SeasonCtx {
  return {
    year: 2020, complete: true, teamCount: 4, regularWeeks: 2, standingsThrough: 2, decidedThrough: 3, playoffTeams: 2, championClubId: 1,
    coverage: "full", slotCounts: { "0": 1, "20": 2 },
    teams: [1, 2, 3, 4].map((c) => ({ clubId: c, ownerId: c * 10, seed: c, finalRank: c, divisionId: null })),
    divisions: [], games: [], lines: null, moves: null, picks: [],
    ...over,
  };
}

export const ctxOf = (seasons: SeasonCtx[], over: Partial<Ctx> = {}): Ctx => ({
  seasons, firstSeason: seasons[0]?.year ?? 2020,
  thresholds: { bigNumberCenti: 15000, monsterGameCenti: 4000, careerPoints: [100000, 200000, 300000] },
  stepTargets: { "career-wins": [2, 3, 4], "playoff-regular": [1, 2, 3], "gameball-collector": [1, 2, 3] },
  ...over,
});

export const line = (week: number, clubId: number, playerId: number, pts: number, started: boolean, extra: Partial<Line> = {}): Line => ({
  week, clubId, playerId, name: `Player ${playerId}`, position: "QB", slot: started ? "QB" : "BE", started, pts, proj: null, ...extra,
});

/** Week 1: 1 beats 2, 3 beats 4. Week 2: 1 beats 3, 2 beats 4. Final (week 3): 1 beats 2. */
export function basicSeason(over: Partial<SeasonCtx> = {}): SeasonCtx {
  return season({
    games: [
      game(1, 1, 2, 12000, 10000),
      game(1, 3, 4, 11000, 9000),
      game(2, 1, 3, 13000, 9500),
      game(2, 2, 4, 10050, 10000),
      game(3, 1, 2, 14000, 12000, { isPlayoff: true, playoffTier: "WINNERS_BRACKET" }),
    ],
    ...over,
  });
}
