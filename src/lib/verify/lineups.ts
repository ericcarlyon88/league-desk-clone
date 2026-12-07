/**
 * Lineup verifier: for every decided game, the points of each side's starters must add up exactly to the score
 * ESPN gives that side. This proves every player-level number we show agrees with the game totals.
 */
import { formatCenti } from "@/lib/points";
import type { Problem } from "./season";

export type LineupGame = {
  matchupPeriod: number;
  homeClubId: number;
  awayClubId: number | null;
  homePointsCenti: number;
  awayPointsCenti: number;
  winner: "home" | "away" | "tie" | "undecided";
};
export type LineupStart = { scoringPeriod: number; clubId: number; started: boolean; pointsCenti: number };

/** periodsOf(matchupPeriod) → the scoring periods (NFL weeks) it covers; a two-week playoff round has two. */
export function verifyLineups(
  games: LineupGame[],
  lineups: LineupStart[],
  periodsOf: (matchupPeriod: number) => number[],
  /** Rosters ESPN sent, including empty ones. Defaults to the clubs that have lineup rows. */
  rosters?: { scoringPeriod: number; clubId: number }[],
  /**
   * Stat corrections ESPN made after the game, by `${matchupPeriod}:${clubId}` (hundredths), each already proven
   * against ESPN's game-day stat tally. A side with one passes when its starters plus the correction equal its score.
   */
  corrections?: ReadonlyMap<string, number>,
): Problem[] {
  const startedSum = new Map<string, number>();
  const hasRoster = new Set<string>((rosters ?? lineups).map((r) => `${r.scoringPeriod}:${r.clubId}`));
  for (const l of lineups) {
    const key = `${l.scoringPeriod}:${l.clubId}`;
    if (l.started) startedSum.set(key, (startedSum.get(key) ?? 0) + l.pointsCenti);
  }
  const problems: Problem[] = [];
  for (const g of games) {
    if (g.winner === "undecided" || g.awayClubId === null) continue;
    for (const [clubId, score] of [
      [g.homeClubId, g.homePointsCenti],
      [g.awayClubId, g.awayPointsCenti],
    ] as const) {
      const periods = periodsOf(g.matchupPeriod);
      const missing = periods.filter((p) => !hasRoster.has(`${p}:${clubId}`));
      if (missing.length) {
        problems.push({ code: "lineup-missing", clubId, matchupPeriod: g.matchupPeriod, message: `Club ${clubId}, period ${g.matchupPeriod}: no lineup for week ${missing.join(", ")}` });
        continue;
      }
      const sum = periods.reduce((acc, p) => acc + (startedSum.get(`${p}:${clubId}`) ?? 0), 0);
      const correction = corrections?.get(`${g.matchupPeriod}:${clubId}`) ?? 0;
      if (sum + correction !== score) {
        problems.push({
          code: "lineup-sum",
          clubId,
          matchupPeriod: g.matchupPeriod,
          message: `Club ${clubId}, period ${g.matchupPeriod}: starters add up to ${formatCenti(sum)}, ESPN score is ${formatCenti(score)}`,
        });
      }
    }
  }
  return problems;
}
