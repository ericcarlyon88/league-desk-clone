/**
 * Playoff chances: the rest of the regular season and the playoff bracket played out many times.
 *
 * Seeding follows ESPN: division winners first, then everyone else by record and points.
 *
 * Model (stated on the page): each team's weekly score is drawn from a normal distribution with that team's mean and
 * spread so far this season, each pulled toward the league average by four weeks' worth of "average" games (so two
 * hot weeks don't make a team a lock). Standings rank by wins (ties count half), then points for, the league's ESPN
 * seeding rule (TOTAL_POINTS_SCORED). The bracket is fixed (no reseeding), top seeds get the byes.
 *
 * A seeded random generator makes the numbers identical on every page load for the same verified data.
 */
import type { Game } from "./types";

export type OddsInput = {
  clubs: number[];
  /** Decided regular-season games so far. */
  played: Game[];
  /** Remaining regular-season games (home/away club ids; scores ignored). */
  remaining: { week: number; homeClubId: number; awayClubId: number }[];
  playoffTeams: number;
  /**
   * Each club's division. ESPN seeds division winners first (by record, then points), then everyone else by record
   * and points: checked against every finished season. Omit for a league without divisions.
   */
  divisionOf?: Map<number, number | null>;
  sims?: number;
  seed?: number;
  /** Weeks of league-average games each team's scoring is pulled toward (default 4). */
  prior?: number;
};

export type TeamOdds = {
  clubId: number;
  playoffs: number;
  bye: number;
  title: number;
  /** Share of runs for each final seed 1..n (index 0 = seed 1). */
  seeds: number[];
  /** True when every run put the team in (or out of) the field. Not the same as clinched. */
  inEveryRun: boolean;
  outEveryRun: boolean;
  meanCenti: number;
};

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rand: () => number) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Seeds in bracket order for a bracket of size p (1 v p, …), standard fixed layout. */
export function bracketOrder(p: number): number[] {
  let order = [1];
  while (order.length < p) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

/** ESPN's seeding: division winners first, then the rest; each group by record, then points for. */
export function seedOrder(clubs: number[], wins: Map<number, number>, pf: Map<number, number>, divisionOf?: Map<number, number | null>): number[] {
  const cmp = (a: number, b: number) => wins.get(b)! - wins.get(a)! || pf.get(b)! - pf.get(a)! || a - b;
  const all = [...clubs].sort(cmp);
  if (!divisionOf || ![...divisionOf.values()].some((d) => d != null)) return all;
  const seen = new Set<number | null>();
  const winners: number[] = [];
  for (const c of all) {
    const d = divisionOf.get(c) ?? null;
    if (d != null && !seen.has(d)) {
      seen.add(d);
      winners.push(c);
    }
  }
  return [...winners, ...all.filter((c) => !winners.includes(c))];
}

export const byeCount = (playoffTeams: number) => {
  let p = 1;
  while (p < playoffTeams) p *= 2;
  return p - playoffTeams;
};

/** Chances for one club in one scenario. */
export type Scenario = { clubId: number; playoffs: number; bye: number; title: number };

/** What one remaining game decides: every club's chances if the home side wins, and if the away side wins. */
export type GameImpact = {
  week: number;
  homeClubId: number;
  awayClubId: number;
  /** Share of runs the home side won (the model's win probability). */
  homeWinProb: number;
  ifHome: Scenario[];
  ifAway: Scenario[];
};

export function playoffOdds(input: OddsInput): TeamOdds[] {
  return simulate(input).teams;
}

/**
 * The simulation. Besides each club's chances, it splits the runs by the result of every remaining game, so the
 * effect of each game on every club comes from the same runs (no extra simulation).
 */
export function simulate(input: OddsInput): { teams: TeamOdds[]; games: GameImpact[] } {
  const { clubs, played, remaining, playoffTeams } = input;
  const sims = input.sims ?? 10000;
  const rand = mulberry32(input.seed ?? 1374431);

  // Scoring model.
  const scores = new Map<number, number[]>(clubs.map((c) => [c, []]));
  const wins = new Map<number, number>(clubs.map((c) => [c, 0]));
  const pf = new Map<number, number>(clubs.map((c) => [c, 0]));
  for (const g of played) {
    if (g.awayClubId === null) continue;
    scores.get(g.homeClubId)?.push(g.homePointsCenti);
    scores.get(g.awayClubId)?.push(g.awayPointsCenti);
    pf.set(g.homeClubId, (pf.get(g.homeClubId) ?? 0) + g.homePointsCenti);
    pf.set(g.awayClubId, (pf.get(g.awayClubId) ?? 0) + g.awayPointsCenti);
    const hw = g.winner === "home" ? 1 : g.winner === "tie" ? 0.5 : 0;
    const aw = g.winner === "away" ? 1 : g.winner === "tie" ? 0.5 : 0;
    wins.set(g.homeClubId, (wins.get(g.homeClubId) ?? 0) + hw);
    wins.set(g.awayClubId, (wins.get(g.awayClubId) ?? 0) + aw);
  }
  const all = [...scores.values()].flat();
  const leagueMean = all.length ? all.reduce((a, b) => a + b, 0) / all.length : 10000;
  const leagueVar = all.length ? all.reduce((a, b) => a + (b - leagueMean) ** 2, 0) / all.length : 2500 ** 2;
  const PRIOR = input.prior ?? 4;
  const model = new Map<number, { mean: number; sd: number }>();
  for (const c of clubs) {
    const s = scores.get(c)!;
    const n = s.length;
    const m = n ? s.reduce((a, b) => a + b, 0) / n : leagueMean;
    const v = n > 1 ? s.reduce((a, b) => a + (b - m) ** 2, 0) / n : leagueVar;
    model.set(c, { mean: (m * n + leagueMean * PRIOR) / (n + PRIOR), sd: Math.sqrt((v * n + leagueVar * PRIOR) / (n + PRIOR)) });
  }
  const draw = (c: number) => {
    const m = model.get(c)!;
    return m.mean + m.sd * normal(rand);
  };

  const n = clubs.length;
  const field = Math.min(playoffTeams, n);
  const byes = byeCount(field);
  let size = 1;
  while (size < field) size *= 2;
  const order = bracketOrder(size);

  const madeCt = new Map<number, number>(clubs.map((c) => [c, 0]));
  const byeCt = new Map<number, number>(clubs.map((c) => [c, 0]));
  const titleCt = new Map<number, number>(clubs.map((c) => [c, 0]));
  const seedCt = new Map<number, number[]>(clubs.map((c) => [c, Array(n).fill(0)]));
  const idx = new Map(clubs.map((c, i) => [c, i]));
  const G = remaining.length;
  const homeWon = new Uint8Array(G);
  const hCount = new Uint32Array(G);
  // [game][club] counts of made / bye / title, split by the game's result.
  const hMade = Array.from({ length: G }, () => new Uint32Array(n));
  const aMade = Array.from({ length: G }, () => new Uint32Array(n));
  const hBye = Array.from({ length: G }, () => new Uint32Array(n));
  const aBye = Array.from({ length: G }, () => new Uint32Array(n));
  const hTitle = Array.from({ length: G }, () => new Uint32Array(n));
  const aTitle = Array.from({ length: G }, () => new Uint32Array(n));
  const made = new Uint8Array(n);
  const bye = new Uint8Array(n);

  for (let s = 0; s < sims; s++) {
    const w = new Map(wins);
    const p = new Map(pf);
    remaining.forEach((g, gi) => {
      const h = draw(g.homeClubId);
      const a = draw(g.awayClubId);
      p.set(g.homeClubId, p.get(g.homeClubId)! + h);
      p.set(g.awayClubId, p.get(g.awayClubId)! + a);
      homeWon[gi] = h > a ? 1 : 0;
      if (h > a) w.set(g.homeClubId, w.get(g.homeClubId)! + 1);
      else w.set(g.awayClubId, w.get(g.awayClubId)! + 1);
    });
    made.fill(0);
    bye.fill(0);
    const ranked = seedOrder(clubs, w, p, input.divisionOf);
    ranked.forEach((c, i) => {
      seedCt.get(c)![i]!++;
      if (i < field) {
        madeCt.set(c, madeCt.get(c)! + 1);
        made[idx.get(c)!] = 1;
      }
      if (i < byes) {
        byeCt.set(c, byeCt.get(c)! + 1);
        bye[idx.get(c)!] = 1;
      }
    });
    // Bracket: slots in bracket order; seeds beyond the field are empty (a bye for the opponent).
    let alive: (number | null)[] = order.map((seed) => (seed <= field ? ranked[seed - 1]! : null));
    while (alive.length > 1) {
      const next: (number | null)[] = [];
      for (let i = 0; i < alive.length; i += 2) {
        const x = alive[i]!, y = alive[i + 1]!;
        if (x === null || y === null) next.push(x ?? y);
        else next.push(draw(x) >= draw(y) ? x : y);
      }
      alive = next;
    }
    if (alive[0] != null) titleCt.set(alive[0], titleCt.get(alive[0])! + 1);
    const champ = alive[0] != null ? idx.get(alive[0])! : -1;
    for (let gi = 0; gi < G; gi++) {
      const home = homeWon[gi] === 1;
      if (home) hCount[gi]!++;
      const M = home ? hMade[gi]! : aMade[gi]!;
      const B = home ? hBye[gi]! : aBye[gi]!;
      for (let ci = 0; ci < n; ci++) {
        if (made[ci]) M[ci]!++;
        if (bye[ci]) B[ci]!++;
      }
      if (champ >= 0) (home ? hTitle[gi]! : aTitle[gi]!)[champ]!++;
    }
  }

  const teams = clubs.map((c) => ({
    clubId: c,
    playoffs: madeCt.get(c)! / sims,
    bye: byeCt.get(c)! / sims,
    title: titleCt.get(c)! / sims,
    seeds: seedCt.get(c)!.map((x) => x / sims),
    inEveryRun: madeCt.get(c)! === sims,
    outEveryRun: madeCt.get(c)! === 0,
    meanCenti: Math.round(model.get(c)!.mean),
  }));
  const games: GameImpact[] = remaining.map((g, gi) => {
    const hn = hCount[gi]!;
    const an = sims - hn;
    const scen = (made: Uint32Array, bye: Uint32Array, title: Uint32Array, d: number): Scenario[] =>
      clubs.map((c, ci) => ({ clubId: c, playoffs: d ? made[ci]! / d : 0, bye: d ? bye[ci]! / d : 0, title: d ? title[ci]! / d : 0 }));
    return {
      week: g.week,
      homeClubId: g.homeClubId,
      awayClubId: g.awayClubId,
      homeWinProb: hn / sims,
      ifHome: scen(hMade[gi]!, hBye[gi]!, hTitle[gi]!, hn),
      ifAway: scen(aMade[gi]!, aBye[gi]!, aTitle[gi]!, an),
    };
  });
  return { teams, games };
}
