/**
 * Season analytics for one club: record, all-play, expected wins, luck and consistency.
 * Every number derives only from verified game scores.
 */
import { decidedRegular, weeklyScores, type Game } from "./types";

export type ClubSeasonStats = {
  clubId: number;
  wins: number;
  losses: number;
  ties: number;
  pointsForCenti: number;
  pointsAgainstCenti: number;
  /** Wins decided by ESPN's tiebreak on level scores. */
  tiebreakWins: number;
  /** Record if the club had played every other club every week. */
  allPlayWins: number;
  allPlayLosses: number;
  allPlayTies: number;
  /** Sum over weeks of (clubs outscored + half of clubs matched) / (clubs − 1). Exact as a fraction, kept in thousandths for display. */
  expectedWinsMilli: number;
  /** Actual wins (ties count half) minus expected wins, in thousandths. Positive = lucky. */
  luckMilli: number;
  weeks: number;
  meanCenti: number;
  medianCenti: number;
  highCenti: number;
  lowCenti: number;
  /** Population standard deviation of weekly scores, in hundredths (rounded to the nearest hundredth). */
  stdevCenti: number;
  /** Weeks with the league's top score / bottom score. */
  topScoreWeeks: number;
  bottomScoreWeeks: number;
};

const div = (a: number, b: number) => Math.round(a / b);

export function seasonStats(games: Game[], regularWeeks: number): ClubSeasonStats[] {
  const regular = decidedRegular(games, regularWeeks);
  const byWeek = weeklyScores(games, regularWeeks);
  const clubs = new Set<number>();
  for (const g of regular) {
    clubs.add(g.homeClubId);
    clubs.add(g.awayClubId!);
  }
  const stats = new Map<number, ClubSeasonStats>();
  for (const id of clubs) {
    stats.set(id, {
      clubId: id, wins: 0, losses: 0, ties: 0, pointsForCenti: 0, pointsAgainstCenti: 0, tiebreakWins: 0,
      allPlayWins: 0, allPlayLosses: 0, allPlayTies: 0, expectedWinsMilli: 0, luckMilli: 0, weeks: 0,
      meanCenti: 0, medianCenti: 0, highCenti: 0, lowCenti: 0, stdevCenti: 0, topScoreWeeks: 0, bottomScoreWeeks: 0,
    });
  }

  for (const g of regular) {
    const h = stats.get(g.homeClubId)!;
    const a = stats.get(g.awayClubId!)!;
    h.pointsForCenti += g.homePointsCenti;
    h.pointsAgainstCenti += g.awayPointsCenti;
    a.pointsForCenti += g.awayPointsCenti;
    a.pointsAgainstCenti += g.homePointsCenti;
    if (g.winner === "home") {
      h.wins++;
      a.losses++;
      if (g.decidedByTiebreak) h.tiebreakWins++;
    } else if (g.winner === "away") {
      a.wins++;
      h.losses++;
      if (g.decidedByTiebreak) a.tiebreakWins++;
    } else {
      h.ties++;
      a.ties++;
    }
  }

  // Expected wins as an exact fraction per club: numerator in half-games over (n-1) per week.
  const expNum = new Map<number, number>(); // sum of (2*beaten + matched) / (2*(n-1)), accumulated as a float of exact parts
  const scoresOf = new Map<number, number[]>();
  for (const week of byWeek.values()) {
    const entries = [...week.entries()];
    const n = entries.length;
    const max = Math.max(...entries.map(([, s]) => s));
    const min = Math.min(...entries.map(([, s]) => s));
    for (const [id, score] of entries) {
      const s = stats.get(id)!;
      let beat = 0, tied = 0, lost = 0;
      for (const [other, os] of entries) {
        if (other === id) continue;
        if (score > os) beat++;
        else if (score === os) tied++;
        else lost++;
      }
      s.allPlayWins += beat;
      s.allPlayLosses += lost;
      s.allPlayTies += tied;
      if (n > 1) expNum.set(id, (expNum.get(id) ?? 0) + (2 * beat + tied) / (2 * (n - 1)));
      if (score === max) s.topScoreWeeks++;
      if (score === min) s.bottomScoreWeeks++;
      scoresOf.set(id, [...(scoresOf.get(id) ?? []), score]);
    }
  }

  for (const s of stats.values()) {
    const scores = (scoresOf.get(s.clubId) ?? []).sort((a, b) => a - b);
    s.weeks = scores.length;
    s.expectedWinsMilli = Math.round((expNum.get(s.clubId) ?? 0) * 1000);
    s.luckMilli = (s.wins * 1000 + s.ties * 500) - s.expectedWinsMilli;
    if (scores.length) {
      const sum = scores.reduce((a, b) => a + b, 0);
      const mean = sum / scores.length;
      s.meanCenti = div(sum, scores.length);
      const mid = Math.floor(scores.length / 2);
      s.medianCenti = scores.length % 2 ? scores[mid]! : div(scores[mid - 1]! + scores[mid]!, 2);
      s.highCenti = scores[scores.length - 1]!;
      s.lowCenti = scores[0]!;
      s.stdevCenti = Math.round(Math.sqrt(scores.reduce((a, x) => a + (x - mean) ** 2, 0) / scores.length));
    }
  }
  return [...stats.values()];
}
