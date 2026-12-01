/**
 * Back-test of the playoff chances: replay finished seasons week by week, record the chance the model gave each team
 * at that point, and compare with what actually happened.
 *
 * Every forecast uses only what was known after that week: the games played so far and the remaining schedule. The
 * result is judged from ESPN's final playoff seeds (made the field, got a bye) and ESPN's champion.
 */
import { byeCount, playoffOdds } from "./playoff-odds";
import type { Game } from "./types";

export type BacktestSeason = {
  year: number;
  clubs: number[];
  regularWeeks: number;
  playoffTeams: number;
  divisionOf?: Map<number, number | null>;
  /** Every decided game of the season (playoff games are ignored). */
  games: Game[];
  /** ESPN's final playoff seed per club (null = missed). */
  seedOf: Map<number, number | null>;
  championClubId: number | null;
};

export type Forecast = {
  year: number;
  /** The forecast was made after this week. */
  afterWeek: number;
  clubId: number;
  playoffs: number;
  bye: number;
  title: number;
  madePlayoffs: boolean;
  gotBye: boolean;
  wonTitle: boolean;
};

export function backtestSeason(s: BacktestSeason, opts: { fromWeek: number; sims?: number; prior?: number }): Forecast[] {
  const regular = s.games.filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= s.regularWeeks);
  const byes = byeCount(Math.min(s.playoffTeams, s.clubs.length));
  const out: Forecast[] = [];
  for (let w = opts.fromWeek; w < s.regularWeeks; w++) {
    const odds = playoffOdds({
      clubs: s.clubs,
      played: regular.filter((g) => g.matchupPeriod <= w),
      remaining: regular.filter((g) => g.matchupPeriod > w).map((g) => ({ week: g.matchupPeriod, homeClubId: g.homeClubId, awayClubId: g.awayClubId! })),
      playoffTeams: s.playoffTeams,
      divisionOf: s.divisionOf,
      sims: opts.sims ?? 5000,
      seed: s.year * 100 + w,
      prior: opts.prior,
    });
    for (const o of odds) {
      const seed = s.seedOf.get(o.clubId) ?? null;
      out.push({
        year: s.year,
        afterWeek: w,
        clubId: o.clubId,
        playoffs: o.playoffs,
        bye: o.bye,
        title: o.title,
        madePlayoffs: seed != null && seed <= s.playoffTeams,
        gotBye: seed != null && seed <= byes,
        wonTitle: s.championClubId === o.clubId,
      });
    }
  }
  return out;
}

export type Bin = { lo: number; hi: number; n: number; meanForecast: number; hitRate: number };

export type Calibration = {
  n: number;
  /** Mean squared error of the forecasts (0 = perfect). */
  brier: number;
  /** Brier of always forecasting the base rate: the bar a useful model must beat. */
  baselineBrier: number;
  /** 1 - brier / baseline: share of the uncertainty the model explains. */
  skill: number;
  /** Forecasts that said 0% or 100% (every simulated run agreed) but were wrong. */
  sureButWrong: number;
  sure: number;
  bins: Bin[];
};

/** Default bins: the certain ends get their own bins so "0%" and "100%" are judged on their own. */
export const BIN_EDGES = [0, 0.000001, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.999999, 1.000001];

export function calibrate(pairs: { p: number; hit: boolean }[], edges = BIN_EDGES): Calibration {
  const n = pairs.length;
  const base = n ? pairs.filter((x) => x.hit).length / n : 0;
  const brier = n ? pairs.reduce((a, x) => a + (x.p - (x.hit ? 1 : 0)) ** 2, 0) / n : 0;
  const baselineBrier = n ? pairs.reduce((a, x) => a + (base - (x.hit ? 1 : 0)) ** 2, 0) / n : 0;
  const bins: Bin[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i]!, hi = edges[i + 1]!;
    const inBin = pairs.filter((x) => x.p >= lo && x.p < hi);
    if (!inBin.length) continue;
    bins.push({
      lo,
      hi: Math.min(hi, 1),
      n: inBin.length,
      meanForecast: inBin.reduce((a, x) => a + x.p, 0) / inBin.length,
      hitRate: inBin.filter((x) => x.hit).length / inBin.length,
    });
  }
  const sure = pairs.filter((x) => x.p === 0 || x.p === 1);
  return {
    n,
    brier,
    baselineBrier,
    skill: baselineBrier ? 1 - brier / baselineBrier : 0,
    sure: sure.length,
    sureButWrong: sure.filter((x) => (x.p === 1) !== x.hit).length,
    bins,
  };
}

export type BacktestReport = {
  seasons: number[];
  fromWeek: number;
  playoffs: Calibration;
  bye: Calibration;
  title: Calibration;
  forecasts: Forecast[];
};

export function backtest(seasons: BacktestSeason[], opts: { fromWeek: number; sims?: number; prior?: number }): BacktestReport {
  const forecasts = seasons.flatMap((s) => backtestSeason(s, opts));
  return {
    seasons: seasons.map((s) => s.year),
    fromWeek: opts.fromWeek,
    playoffs: calibrate(forecasts.map((f) => ({ p: f.playoffs, hit: f.madePlayoffs }))),
    bye: calibrate(forecasts.filter((f) => byeCountFor(seasons, f.year) > 0).map((f) => ({ p: f.bye, hit: f.gotBye }))),
    title: calibrate(forecasts.map((f) => ({ p: f.title, hit: f.wonTitle }))),
    forecasts,
  };
}

function byeCountFor(seasons: BacktestSeason[], year: number) {
  const s = seasons.find((x) => x.year === year)!;
  return byeCount(Math.min(s.playoffTeams, s.clubs.length));
}
