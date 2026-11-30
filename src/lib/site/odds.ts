/** Playoff chances for the current season, from verified games only, memoised per (season, verified week). */
import { playoffOdds, type TeamOdds } from "@/lib/analytics/playoff-odds";
import type { League, SeasonInfo } from "./model";

/** Chances are shown from week 8, i.e. once 7 weeks are verified. */
export const ODDS_FROM_WEEK = 8;

export type SeasonOdds = {
  season: SeasonInfo;
  /** Week the chances are "after". */
  afterWeek: number;
  weeksLeft: number;
  odds: TeamOdds[];
  /** Playoff chance after each week from 7 on, per club (oldest first). */
  trend: Map<number, number[]>;
  trendWeeks: number[];
};

const memo = new Map<string, SeasonOdds | null>();

export function oddsAvailable(s: SeasonInfo | undefined): s is SeasonInfo {
  return !!s && !s.complete && s.standingsThrough >= ODDS_FROM_WEEK - 1 && s.standingsThrough < s.regularWeeks;
}

export function seasonOdds(L: League): SeasonOdds | null {
  const s = L.current;
  if (!oddsAvailable(s)) return null;
  const key = `${s.year}:${s.standingsThrough}:${L.gamesOf(s.year).length}`;
  if (memo.has(key)) return memo.get(key)!;
  const clubs = L.teamsOf(s.year).map((t) => t.clubId);
  const regular = L.gamesOf(s.year).filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= s.regularWeeks);
  const future = L.schedule.filter((g) => g.season === s.year && !g.isPlayoff && g.matchupPeriod <= s.regularWeeks);
  const run = (through: number, sims: number) =>
    playoffOdds({
      clubs,
      played: regular.filter((g) => g.matchupPeriod <= through),
      remaining: [...regular.filter((g) => g.matchupPeriod > through), ...future].map((g) => ({ week: g.matchupPeriod, homeClubId: g.homeClubId, awayClubId: g.awayClubId! })),
      playoffTeams: s.playoffTeams,
      sims,
    });
  const odds = run(s.standingsThrough, 20000);
  const trendWeeks: number[] = [];
  const trend = new Map<number, number[]>(clubs.map((c) => [c, []]));
  for (let w = ODDS_FROM_WEEK - 1; w <= s.standingsThrough; w++) {
    const o = w === s.standingsThrough ? odds : run(w, 5000);
    trendWeeks.push(w);
    for (const t of o) trend.get(t.clubId)!.push(t.playoffs);
  }
  const out: SeasonOdds = { season: s, afterWeek: s.standingsThrough, weeksLeft: s.regularWeeks - s.standingsThrough, odds, trend, trendWeeks };
  memo.clear();
  memo.set(key, out);
  return out;
}
