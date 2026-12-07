/** Plain inputs for the analytics. All points are integer hundredths (see src/lib/points.ts). */
export type Game = {
  season: number;
  matchupPeriod: number;
  homeClubId: number;
  awayClubId: number | null;
  homePointsCenti: number;
  awayPointsCenti: number;
  winner: "home" | "away" | "tie" | "undecided";
  isPlayoff: boolean;
  playoffTier: string | null;
  decidedByTiebreak: boolean;
  homeLineupComplete: boolean | null;
  awayLineupComplete: boolean | null;
  /** A stat correction ESPN made after the game (hundredths): the score minus what the starters add up to now. */
  homeStatCorrectionCenti?: number | null;
  awayStatCorrectionCenti?: number | null;
};

export type Lineup = {
  scoringPeriod: number;
  clubId: number;
  playerId: number;
  slot: string;
  started: boolean;
  pointsCenti: number;
  position: string | null;
};

/** Regular-season games that have a result and two teams. */
export function decidedRegular(games: Game[], regularWeeks: number): Game[] {
  return games.filter((g) => !g.isPlayoff && g.matchupPeriod <= regularWeeks && g.awayClubId !== null && g.winner !== "undecided");
}

/** Each club's score in each regular-season week: Map<week, Map<clubId, centi>>. */
export function weeklyScores(games: Game[], regularWeeks: number): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  for (const g of decidedRegular(games, regularWeeks)) {
    const week = out.get(g.matchupPeriod) ?? new Map<number, number>();
    week.set(g.homeClubId, g.homePointsCenti);
    week.set(g.awayClubId!, g.awayPointsCenti);
    out.set(g.matchupPeriod, week);
  }
  return out;
}
