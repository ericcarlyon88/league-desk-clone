/**
 * League insights: schedule swaps, power rankings by week, perfect-lineup standings, trades, dropped players who got
 * away, and the most loyal players. Pure functions over verified games and lineups; points are integer hundredths.
 */
import type { Game } from "./types";
import { decidedRegular } from "./types";
import type { PlayerLine, SideKind } from "./players";

export type WLT = { w: number; l: number; t: number };
const wlt = (): WLT => ({ w: 0, l: 0, t: 0 });
const tally = (r: WLT, us: number, them: number) => (us > them ? r.w++ : us < them ? r.l++ : r.t++);
export const winShare = (r: WLT) => (r.w + r.l + r.t ? (r.w + r.t / 2) / (r.w + r.l + r.t) : 0);

/** Each club's score and opponent per regular-season week. */
function weekly(games: Game[], regularWeeks: number) {
  const by = new Map<number, Map<number, { score: number; opp: number }>>();
  for (const g of decidedRegular(games, regularWeeks)) {
    const wk = by.get(g.matchupPeriod) ?? new Map<number, { score: number; opp: number }>();
    wk.set(g.homeClubId, { score: g.homePointsCenti, opp: g.awayClubId! });
    wk.set(g.awayClubId!, { score: g.awayPointsCenti, opp: g.homeClubId });
    by.set(g.matchupPeriod, wk);
  }
  return by;
}

/**
 * Schedule swap: club A's record had it played club B's schedule. Each week A's score meets the score of B's
 * opponent; when B's opponent was A itself, A meets B. The diagonal is each club's real record.
 */
export function scheduleSwap(games: Game[], regularWeeks: number, clubs: number[]): Map<number, Map<number, WLT>> {
  const by = weekly(games, regularWeeks);
  const out = new Map(clubs.map((a) => [a, new Map(clubs.map((b) => [b, wlt()]))]));
  for (const wk of by.values()) {
    for (const a of clubs) {
      const mine = wk.get(a);
      if (!mine) continue;
      for (const b of clubs) {
        const theirs = wk.get(b);
        if (!theirs) continue;
        const foe = theirs.opp === a ? b : theirs.opp;
        const foeScore = wk.get(foe)?.score;
        if (foeScore === undefined) continue;
        tally(out.get(a)!.get(b)!, mine.score, foeScore);
      }
    }
  }
  return out;
}

/** The weeks behind one schedule-swap cell: A's score against the opponent B faced that week. */
export function swapWeeks(games: Game[], regularWeeks: number, a: number, b: number) {
  const out: { week: number; foe: number; us: number; them: number }[] = [];
  for (const [week, wk] of [...weekly(games, regularWeeks)].sort((x, y) => x[0] - y[0])) {
    const mine = wk.get(a), theirs = wk.get(b);
    if (!mine || !theirs) continue;
    const foe = theirs.opp === a ? b : theirs.opp;
    const them = wk.get(foe)?.score;
    if (them !== undefined) out.push({ week, foe, us: mine.score, them });
  }
  return out;
}

/**
 * Power rankings after each week: rank by all-play win share to date (every team against every other team, every
 * week), ties broken by points for. Rank 1 is best.
 */
export function powerHistory(games: Game[], regularWeeks: number, clubs: number[]) {
  const by = weekly(games, regularWeeks);
  const weeks = [...by.keys()].sort((a, b) => a - b);
  const ap = new Map(clubs.map((c) => [c, wlt()]));
  const pf = new Map(clubs.map((c) => [c, 0]));
  const ranks = new Map(clubs.map((c) => [c, [] as (number | null)[]]));
  for (const w of weeks) {
    const wk = by.get(w)!;
    for (const [c, s] of wk) {
      if (!ap.has(c)) continue;
      pf.set(c, pf.get(c)! + s.score);
      for (const [o, t] of wk) if (o !== c) tally(ap.get(c)!, s.score, t.score);
    }
    const order = clubs.filter((c) => ap.get(c)!.w + ap.get(c)!.l + ap.get(c)!.t > 0).sort((a, b) => winShare(ap.get(b)!) - winShare(ap.get(a)!) || pf.get(b)! - pf.get(a)! || a - b);
    for (const c of clubs) ranks.get(c)!.push(order.includes(c) ? order.indexOf(c) + 1 : null);
  }
  return { weeks, ranks };
}

export type PerfectRow = {
  clubId: number;
  asPlayed: WLT;
  /** This club with its best possible lineup every week, opponents as they played. */
  youPerfect: WLT;
  /** Every club with its best possible lineup. */
  allPerfect: WLT;
  /** Losses a perfect lineup would have turned into wins. */
  costly: { week: number; opp: number; us: number; best: number; them: number }[];
  benchLost: number;
};

/**
 * Standings if lineups had been perfect. `best(week, club)` is the best legal lineup's points from that week's
 * roster (null when unknown: then the real score stands in for it).
 */
export function perfectStandings(games: Game[], regularWeeks: number, clubs: number[], best: (week: number, club: number) => number | null): PerfectRow[] {
  const rows = new Map<number, PerfectRow>(clubs.map((c) => [c, { clubId: c, asPlayed: wlt(), youPerfect: wlt(), allPerfect: wlt(), costly: [], benchLost: 0 }]));
  for (const g of decidedRegular(games, regularWeeks)) {
    for (const [c, us, o, them] of [[g.homeClubId, g.homePointsCenti, g.awayClubId!, g.awayPointsCenti], [g.awayClubId!, g.awayPointsCenti, g.homeClubId, g.homePointsCenti]] as const) {
      const r = rows.get(c);
      if (!r) continue;
      const mine = Math.max(us, best(g.matchupPeriod, c) ?? us);
      const theirs = Math.max(them, best(g.matchupPeriod, o) ?? them);
      tally(r.asPlayed, us, them);
      tally(r.youPerfect, mine, them);
      tally(r.allPerfect, mine, theirs);
      r.benchLost += mine - us;
      if (us < them && mine > them) r.costly.push({ week: g.matchupPeriod, opp: o, us, best: mine, them });
    }
  }
  return [...rows.values()];
}

export type TradeIn = { id: string; season: number; week: number | null; items: { playerId: number; fromClubId: number | null; toClubId: number | null }[] };
export type TradeSide = { clubId: number; players: { playerId: number; startedCenti: number; starts: number }[]; startedCenti: number };
export type TradeReport = { id: string; season: number; week: number | null; sides: TradeSide[]; winner: number | null; margin: number };

/**
 * What each side of a trade got: the started points of the players it received, for that club, from the trade's
 * week to the end of that season (countable weeks only).
 */
export function tradeReport(trades: TradeIn[], lines: PlayerLine[], kindOf: SideKind): TradeReport[] {
  return trades.map((t) => {
    const clubs = [...new Set(t.items.map((i) => i.toClubId).filter((c): c is number => c != null))];
    const sides: TradeSide[] = clubs.map((club) => {
      const players = t.items
        .filter((i) => i.toClubId === club)
        .map((i) => {
          let pts = 0, starts = 0;
          for (const l of lines) {
            if (l.season !== t.season || l.playerId !== i.playerId || l.clubId !== club || !l.started || (t.week != null && l.week < t.week)) continue;
            if (!kindOf(l.season, l.week, l.clubId)) continue;
            pts += l.pointsCenti;
            starts++;
          }
          return { playerId: i.playerId, startedCenti: pts, starts };
        });
      return { clubId: club, players, startedCenti: players.reduce((a, p) => a + p.startedCenti, 0) };
    });
    const sorted = [...sides].sort((a, b) => b.startedCenti - a.startedCenti);
    const margin = sorted.length > 1 ? sorted[0]!.startedCenti - sorted[1]!.startedCenti : 0;
    return { id: t.id, season: t.season, week: t.week, sides, winner: sorted.length > 1 && margin > 0 ? sorted[0]!.clubId : null, margin };
  });
}

export type DropIn = { season: number; week: number | null; playerId: number; fromClubId: number };
export type GotAway = DropIn & { startedCenti: number; starts: number; byClubs: number[] };

/** Dropped players' started points for other clubs for the rest of that season (countable weeks only). */
export function gotAway(drops: DropIn[], lines: PlayerLine[], kindOf: SideKind): GotAway[] {
  const bySeasonPlayer = new Map<string, PlayerLine[]>();
  for (const l of lines) if (l.started) bySeasonPlayer.set(`${l.season}:${l.playerId}`, [...(bySeasonPlayer.get(`${l.season}:${l.playerId}`) ?? []), l]);
  return drops.map((d) => {
    let pts = 0, starts = 0;
    const by = new Set<number>();
    for (const l of bySeasonPlayer.get(`${d.season}:${d.playerId}`) ?? []) {
      if (l.clubId === d.fromClubId || (d.week != null && l.week < d.week) || !kindOf(l.season, l.week, l.clubId)) continue;
      pts += l.pointsCenti;
      starts++;
      by.add(l.clubId);
    }
    return { ...d, startedCenti: pts, starts, byClubs: [...by] };
  });
}

export type Loyalty = { playerId: number; ownerId: number; seasons: number[]; starts: number; startedCenti: number };

/** Seasons each player spent on each owner's roster, with their started points for that owner (countable weeks). */
export function loyalty(lines: PlayerLine[], kindOf: SideKind, ownerOf: (season: number, clubId: number) => number | null | undefined): Loyalty[] {
  const m = new Map<string, Loyalty>();
  for (const l of lines) {
    const o = ownerOf(l.season, l.clubId);
    if (o == null) continue;
    const key = `${l.playerId}:${o}`;
    const r = m.get(key) ?? { playerId: l.playerId, ownerId: o, seasons: [], starts: 0, startedCenti: 0 };
    if (!r.seasons.includes(l.season)) r.seasons.push(l.season);
    if (l.started && kindOf(l.season, l.week, l.clubId)) {
      r.starts++;
      r.startedCenti += l.pointsCenti;
    }
    m.set(key, r);
  }
  for (const r of m.values()) r.seasons.sort((a, b) => a - b);
  return [...m.values()];
}

/** The longest run of consecutive seasons in a sorted list. */
export function longestRun(seasons: number[]): number {
  let best = 0, cur = 0;
  seasons.forEach((s, i) => {
    cur = i && seasons[i - 1] === s - 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
  });
  return best;
}
