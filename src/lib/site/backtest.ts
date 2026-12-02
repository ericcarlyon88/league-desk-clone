/**
 * The playoff-chances back-test for the site: every finished season replayed from week 7, the chances the model
 * would have given, and how often they came true. Finished seasons don't change, so it is worked out once per
 * server process (a few seconds) and kept.
 *
 * `npm run backtest` prints the same numbers in more detail.
 */
import { backtest, calibrate, type BacktestReport, type BacktestSeason, type Calibration } from "@/lib/analytics/backtest";
import type { League } from "./model";
import { ODDS_FROM_WEEK } from "./odds";

export const BACKTEST_SIMS = 5000;
/** Coarser bins for the page, so each row has enough forecasts to mean something. */
export const PAGE_BINS = [0, 0.000001, 0.1, 0.3, 0.5, 0.7, 0.9, 0.999999, 1.000001];

export function backtestSeasons(L: League): BacktestSeason[] {
  return L.seasons
    .filter((s) => s.complete && s.regularWeeks > ODDS_FROM_WEEK - 1)
    .map((s) => ({
      year: s.year,
      clubs: L.teamsOf(s.year).map((t) => t.clubId),
      regularWeeks: s.regularWeeks,
      playoffTeams: s.playoffTeams,
      divisionOf: new Map(L.teamsOf(s.year).map((t) => [t.clubId, t.divisionId] as const)),
      games: L.gamesOf(s.year),
      seedOf: new Map(L.teamsOf(s.year).map((t) => [t.clubId, t.playoffSeed] as const)),
      championClubId: s.championClubId,
    }))
    .sort((a, b) => a.year - b.year);
}

export type SiteBacktest = { report: BacktestReport; playoffsPage: Calibration };

// On globalThis so the start-up warm-up (src/lib/site/warm.ts) and the pages share it.
const holder = globalThis as { __ldBacktestMemo?: { key: string; value: SiteBacktest | null } };

export function siteBacktest(L: League): SiteBacktest | null {
  const seasons = backtestSeasons(L);
  const key = seasons.map((s) => `${s.year}:${s.games.length}`).join(",");
  if (holder.__ldBacktestMemo?.key === key) return holder.__ldBacktestMemo.value;
  const report = seasons.length ? backtest(seasons, { fromWeek: ODDS_FROM_WEEK - 1, sims: BACKTEST_SIMS }) : null;
  const value = report ? { report, playoffsPage: calibrate(report.forecasts.map((f) => ({ p: f.playoffs, hit: f.madePlayoffs })), PAGE_BINS) } : null;
  holder.__ldBacktestMemo = { key, value };
  return value;
}
