/**
 * Sample data for the UI mockups. Every number here is SAMPLE: fictional owners ("Owner A") and teams
 * ("Team Alpha") from a seeded simulation, so nothing can pass for the league's real history. It is internally
 * consistent (standings add up from games, awards come from the same games), so the mockups show the site's real
 * rules without real data.
 */
import { AWARDS, type Step, type TierKey } from "../../src/components/hardware/hardware-art";

// ---------------------------------------------------------------------------------------------------------------
// Owners and teams (all fictional)
// ---------------------------------------------------------------------------------------------------------------

export interface Owner {
  id: string;
  name: string;
  team: string;
  color: string;
  from: number;
  to: number | null;
  skill: number;
}

export const OWNERS: Owner[] = [
  { id: "a", name: "Owner A", team: "Team Alpha", color: "#fbbf24", from: 2013, to: null, skill: 9 },
  { id: "b", name: "Owner B", team: "Team Bravo", color: "#4ade80", from: 2013, to: null, skill: 6 },
  { id: "c", name: "Owner C", team: "Team Charlie", color: "#f87171", from: 2013, to: null, skill: 4 },
  { id: "d", name: "Owner D", team: "Team Delta", color: "#e879f9", from: 2013, to: null, skill: 3 },
  { id: "e", name: "Owner E", team: "Team Echo", color: "#38bdf8", from: 2013, to: null, skill: 1 },
  { id: "f", name: "Owner F", team: "Team Foxtrot", color: "#f59e0b", from: 2013, to: null, skill: 0 },
  { id: "g", name: "Owner G", team: "Team Golf", color: "#e2e8f0", from: 2013, to: null, skill: -2 },
  { id: "h", name: "Owner H", team: "Team Hotel", color: "#fb923c", from: 2013, to: null, skill: -3 },
  { id: "i", name: "Owner I", team: "Team India", color: "#a3e635", from: 2013, to: null, skill: -5 },
  { id: "j", name: "Owner J", team: "Team Juliet", color: "#67e8f9", from: 2018, to: null, skill: -1 },
  { id: "k", name: "Owner K", team: "Team Kilo", color: "#94a3b8", from: 2013, to: 2017, skill: -4 },
];
export const ownerById = new Map(OWNERS.map((o) => [o.id, o]));
export const own = (id: string) => ownerById.get(id)!;

export const FIRST = 2013;
export const CURRENT = 2026;
/** 2026 is in week 12 (live); weeks 1 to 11 are final. */
export const LIVE_WEEK = 12;
export const REG_WEEKS = 14;
/**
 * League format. The real app must read these from ESPN's mSettings view (scheduleSettings: matchupPeriodCount,
 * playoffTeamCount, playoff seeding and byes) per season, never hard-code them; formats can change between seasons.
 */
export const SETTINGS = { regWeeks: REG_WEEKS, playoffTeams: 6, byes: 2 } as const;

// ---------------------------------------------------------------------------------------------------------------
// Seeded random numbers
// ---------------------------------------------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261130);
function normal(r: () => number) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

// ---------------------------------------------------------------------------------------------------------------
// Seasons
// ---------------------------------------------------------------------------------------------------------------

export type GameKind = "reg" | "qf" | "sf" | "final" | "third" | "cons1" | "sacko";
export interface Game {
  year: number;
  week: number;
  kind: GameKind;
  home: string;
  away: string;
  /** Scores in integer hundredths of a point, as ESPN reports them and the app stores them. */
  hs: number;
  as: number;
  final: boolean;
  /** Side whose lineup ESPN's history left short (2013 to 2016 only). Player points must not be shown for it. */
  incomplete: "home" | "away" | null;
  topHome: { pos: string; player: string; pts: number };
  topAway: { pos: string; player: string; pts: number };
}
export interface Row {
  id: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  streak: string;
  seed: number;
}
export interface Season {
  year: number;
  owners: string[];
  games: Game[];
  /** Standings after the regular season (or through the last final week for the current season). */
  table: Row[];
  complete: boolean;
  weeksFinal: number;
  champion?: string;
  runnerUp?: string;
  third?: string;
  sacko?: string;
}

const POS = ["QB", "RB", "WR", "TE", "QB", "WR", "RB", "FLEX", "D/ST", "K"];
const playerFor = (r: () => number) => ({
  pos: POS[Math.floor(r() * POS.length)]!,
  player: `Sample Player ${String(1 + Math.floor(r() * 180)).padStart(3, "0")}`,
  pts: 1400 + Math.floor(r() * 2600),
});

function score(mean: number, r: () => number) {
  return Math.max(5200, Math.min(22400, Math.round(mean + normal(r) * 2300)));
}

export const winnerOf = (g: Game) => (g.hs > g.as ? g.home : g.as > g.hs ? g.away : null);
export const loserOf = (g: Game) => (g.hs > g.as ? g.away : g.as > g.hs ? g.home : null);

function tableFrom(owners: string[], games: Game[]): Row[] {
  const rows = new Map<string, Row & { results: string[] }>(
    owners.map((id) => [id, { id, w: 0, l: 0, t: 0, pf: 0, pa: 0, streak: "", seed: 0, results: [] }]),
  );
  for (const g of games.filter((x) => x.kind === "reg" && x.final).sort((a, b) => a.week - b.week)) {
    const h = rows.get(g.home)!;
    const a = rows.get(g.away)!;
    h.pf += g.hs;
    h.pa += g.as;
    a.pf += g.as;
    a.pa += g.hs;
    if (g.hs > g.as) {
      h.w++;
      a.l++;
      h.results.push("W");
      a.results.push("L");
    } else if (g.as > g.hs) {
      a.w++;
      h.l++;
      h.results.push("L");
      a.results.push("W");
    } else {
      h.t++;
      a.t++;
      h.results.push("T");
      a.results.push("T");
    }
  }
  const list = [...rows.values()].sort((x, y) => y.w + y.t / 2 - (x.w + x.t / 2) || y.pf - x.pf);
  list.forEach((r, i) => {
    r.seed = i + 1;
    const last = r.results.at(-1) ?? "";
    let n = 0;
    for (let k = r.results.length - 1; k >= 0 && r.results[k] === last; k--) n++;
    r.streak = last ? `${last}${n}` : "—";
  });
  return list.map(({ results: _r, ...rest }) => rest);
}

function roundRobin(ids: string[]) {
  const t = [...ids];
  const rounds: [string, string][][] = [];
  for (let r = 0; r < t.length - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < t.length / 2; i++) pairs.push(r % 2 ? [t[i]!, t[t.length - 1 - i]!] : [t[t.length - 1 - i]!, t[i]!]);
    rounds.push(pairs);
    t.splice(1, 0, t.pop()!);
  }
  return rounds;
}

function simulateSeason(year: number): Season {
  const owners = OWNERS.filter((o) => o.from <= year && (o.to === null || o.to >= year)).map((o) => o.id);
  const mean = new Map(owners.map((id) => [id, 11500 + own(id).skill * 140 + normal(rand) * 700]));
  const rounds = roundRobin(owners.slice().sort(() => rand() - 0.5));
  const games: Game[] = [];
  const isCurrent = year === CURRENT;
  const weeksFinal = isCurrent ? LIVE_WEEK - 1 : 17;
  const mk = (week: number, kind: GameKind, home: string, away: string): Game => {
    const live = isCurrent && week === LIVE_WEEK;
    const future = isCurrent && week > LIVE_WEEK;
    let hs = future ? 0 : score(mean.get(home)!, rand);
    let as = future ? 0 : score(mean.get(away)!, rand);
    if (live) {
      // Partway through Sunday: about 60% scored.
      hs = Math.round(hs * (0.5 + rand() * 0.2));
      as = Math.round(as * (0.5 + rand() * 0.2));
    }
    const inc = year <= 2016 && kind === "reg" && rand() < 0.07 ? (rand() < 0.5 ? "home" : "away") : null;
    return {
      year,
      week,
      kind,
      home,
      away,
      hs,
      as,
      final: !live && !future,
      incomplete: inc,
      topHome: playerFor(rand),
      topAway: playerFor(rand),
    };
  };
  for (let w = 1; w <= REG_WEEKS; w++) for (const [h, a] of rounds[(w - 1) % rounds.length]!) games.push(mk(w, "reg", h, a));
  const table = tableFrom(owners, games);
  const s: Season = { year, owners, games, table, complete: !isCurrent, weeksFinal };
  if (isCurrent) return s;

  // Playoffs: top 6, seeds 1 and 2 on a bye. Weeks 15 to 17. Consolation: seeds 7 to 10, the last loser takes the Sacko.
  const seed = (n: number) => table[n - 1]!.id;
  const q1 = mk(15, "qf", seed(3), seed(6));
  const q2 = mk(15, "qf", seed(4), seed(5));
  const c1 = mk(15, "cons1", seed(7), seed(10));
  const c2 = mk(15, "cons1", seed(8), seed(9));
  for (const g of [q1, q2, c1, c2]) if (g.hs === g.as) g.hs += 1;
  games.push(q1, q2, c1, c2);
  const qWin = [winnerOf(q1)!, winnerOf(q2)!].sort((x, y) => table.findIndex((r) => r.id === x) - table.findIndex((r) => r.id === y));
  const s1 = mk(16, "sf", seed(1), qWin[1]!);
  const s2 = mk(16, "sf", seed(2), qWin[0]!);
  const sk = mk(16, "sacko", loserOf(c1)!, loserOf(c2)!);
  for (const g of [s1, s2, sk]) if (g.hs === g.as) g.hs += 1;
  games.push(s1, s2, sk);
  const fin = mk(17, "final", winnerOf(s1)!, winnerOf(s2)!);
  const thr = mk(17, "third", loserOf(s1)!, loserOf(s2)!);
  for (const g of [fin, thr]) if (g.hs === g.as) g.hs += 1;
  games.push(fin, thr);
  s.champion = winnerOf(fin)!;
  s.runnerUp = loserOf(fin)!;
  s.third = winnerOf(thr)!;
  s.sacko = loserOf(sk)!;
  return s;
}

export const SEASONS: Season[] = [];
for (let y = FIRST; y <= CURRENT; y++) SEASONS.push(simulateSeason(y));
export const season = (y: number) => SEASONS.find((s) => s.year === y)!;

// ---------------------------------------------------------------------------------------------------------------
// Awards (a sample subset of the 58, computed from the sample games)
// ---------------------------------------------------------------------------------------------------------------

export interface Grant {
  awardId: string;
  owner: string;
  year: number;
  week?: number;
  step?: Step;
  note: string;
}
export const GRANTS: Grant[] = [];
const award = (id: string) => AWARDS.find((a) => a.id === id)!;

const careerRegWins = new Map<string, number>();
const playoffApps = new Map<string, number>();
const gameballs = new Map<string, number>();
const titlesByYear = new Map<number, string>();
const LADDERS: Record<string, { counts: Map<string, number>; at: [number, number, number] }> = {
  "career-wins": { counts: careerRegWins, at: [50, 100, 150] },
  "playoff-regular": { counts: playoffApps, at: [5, 8, 11] },
  "gameball-collector": { counts: gameballs, at: [10, 25, 50] },
};
const STEPS: Step[] = ["bronze", "silver", "gold"];

for (const s of SEASONS) {
  const reg = s.games.filter((g) => g.kind === "reg" && g.final);
  // Weekly
  for (let w = 1; w <= Math.min(REG_WEEKS, s.weeksFinal); w++) {
    const wk = reg.filter((g) => g.week === w);
    let top = { id: "", pts: -1 };
    for (const g of wk) {
      if (g.hs > top.pts) top = { id: g.home, pts: g.hs };
      if (g.as > top.pts) top = { id: g.away, pts: g.as };
      const margin = Math.abs(g.hs - g.as);
      const win = winnerOf(g);
      if (win && margin < 100) GRANTS.push({ awardId: "photo-finish", owner: win, year: s.year, week: w, note: `Won by ${(margin / 100).toFixed(2)}` });
      const wScore = win === g.home ? g.hs : g.as;
      if (win && wScore < 9500) GRANTS.push({ awardId: "the-horseshoe", owner: win, year: s.year, week: w, note: `Won with ${(wScore / 100).toFixed(2)}` });
    }
    GRANTS.push({ awardId: "gameball", owner: top.id, year: s.year, week: w, note: `Week ${w} high, ${(top.pts / 100).toFixed(2)}` });
    gameballs.set(top.id, (gameballs.get(top.id) ?? 0) + 1);
  }
  for (const g of reg) {
    const win = winnerOf(g);
    if (win) careerRegWins.set(win, (careerRegWins.get(win) ?? 0) + 1);
  }
  if (s.complete) {
    for (const r of s.table.slice(0, 6)) playoffApps.set(r.id, (playoffApps.get(r.id) ?? 0) + 1);
    GRANTS.push({ awardId: "the-champs-cup", owner: s.champion!, year: s.year, note: `${s.year} champion` });
    GRANTS.push({ awardId: "runner-up", owner: s.runnerUp!, year: s.year, note: `${s.year} final` });
    GRANTS.push({ awardId: "third-place", owner: s.third!, year: s.year, note: `${s.year} third-place game` });
    GRANTS.push({ awardId: "the-sacko", owner: s.sacko!, year: s.year, note: `${s.year} last place` });
    GRANTS.push({ awardId: "regular-season-crown", owner: s.table[0]!.id, year: s.year, note: `${s.year} #1 seed` });
    const pfTop = [...s.table].sort((a, b) => b.pf - a.pf)[0]!;
    GRANTS.push({ awardId: "points-title", owner: pfTop.id, year: s.year, note: `${(pfTop.pf / 100).toFixed(2)} points` });
    let hi = { id: "", pts: -1, w: 0 };
    let beat = { id: "", m: -1, w: 0 };
    for (const g of reg) {
      if (g.hs > hi.pts) hi = { id: g.home, pts: g.hs, w: g.week };
      if (g.as > hi.pts) hi = { id: g.away, pts: g.as, w: g.week };
      const m = Math.abs(g.hs - g.as);
      if (m > beat.m) beat = { id: winnerOf(g) ?? g.home, m, w: g.week };
    }
    GRANTS.push({ awardId: "season-high", owner: hi.id, year: s.year, week: hi.w, note: `${(hi.pts / 100).toFixed(2)} in week ${hi.w}` });
    GRANTS.push({ awardId: "biggest-beatdown", owner: beat.id, year: s.year, week: beat.w, note: `Won by ${(beat.m / 100).toFixed(2)}` });
    titlesByYear.set(s.year, s.champion!);
    if (titlesByYear.get(s.year - 1) === s.champion) GRANTS.push({ awardId: "back-to-back", owner: s.champion!, year: s.year, note: `${s.year - 1} and ${s.year}` });
    const inFive = [0, 1, 2, 3, 4].filter((k) => titlesByYear.get(s.year - k) === s.champion).length;
    if (inFive === 3 && !GRANTS.some((g) => g.awardId === "dynasty" && g.owner === s.champion && g.year > s.year - 5))
      GRANTS.push({ awardId: "dynasty", owner: s.champion!, year: s.year, note: `3 titles in 5 seasons` });
  }
  if (s.year === FIRST) for (const id of s.owners) if (own(id).to === null) GRANTS.push({ awardId: "original", owner: id, year: FIRST, note: "In the league since 2013" });
  // Ladders: grant each step in the season it is reached.
  for (const [id, lad] of Object.entries(LADDERS)) {
    for (const o of s.owners) {
      const n = lad.counts.get(o) ?? 0;
      lad.at.forEach((need, i) => {
        if (n >= need && !GRANTS.some((g) => g.awardId === id && g.owner === o && g.step === STEPS[i]))
          GRANTS.push({ awardId: id, owner: o, year: s.year, step: STEPS[i], note: `${need} reached in ${s.year}` });
      });
    }
  }
}

/** Sample admin statuses: The Horseshoe is disabled (shows as paused), Original is archived (retired). */
export const AWARD_STATUS: Record<string, "enabled" | "disabled" | "archived"> = Object.fromEntries(
  AWARDS.map((a) => [a.id, a.id === "the-horseshoe" ? "disabled" : a.id === "original" ? "archived" : "enabled"]),
);
export const stateOf = (awardId: string) =>
  AWARD_STATUS[awardId] === "disabled" ? "paused" : AWARD_STATUS[awardId] === "archived" ? "retired" : "earned";

export const numPts = (label: string) => Number(label.replace("−", "-").replace("+", ""));
export function grantPts(g: Grant) {
  const a = award(g.awardId);
  if (g.step) return numPts(a.steps!.find((s) => s.step === g.step)!.pts);
  return numPts(a.pts);
}
export function hardwareScore(owner: string, year?: number) {
  return GRANTS.filter((g) => g.owner === owner && (year === undefined || g.year === year)).reduce((t, g) => t + grantPts(g), 0);
}
export function trophyCount(owner: string, year?: number) {
  return GRANTS.filter((g) => g.owner === owner && (year === undefined || g.year === year) && grantPts(g) > 0).length;
}

// ---------------------------------------------------------------------------------------------------------------
// Careers and head-to-head
// ---------------------------------------------------------------------------------------------------------------

export interface Career {
  id: string;
  seasons: number;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  titles: number;
  finals: number;
  playoffs: number;
  sackos: number;
  best: string;
}
export function career(id: string): Career {
  const c: Career = { id, seasons: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, titles: 0, finals: 0, playoffs: 0, sackos: 0, best: "—" };
  let bestRank = 99;
  for (const s of SEASONS) {
    const r = s.table.find((x) => x.id === id);
    if (!r) continue;
    c.seasons++;
    c.w += r.w;
    c.l += r.l;
    c.t += r.t;
    c.pf += r.pf;
    c.pa += r.pa;
    if (!s.complete) continue;
    if (r.seed <= 6) c.playoffs++;
    if (s.champion === id) c.titles++;
    if (s.champion === id || s.runnerUp === id) c.finals++;
    if (s.sacko === id) c.sackos++;
    const rank = finishOf(s, id);
    if (rank < bestRank) bestRank = rank;
  }
  c.best = bestRank === 99 ? "—" : ordinal(bestRank);
  return c;
}
export function finishOf(s: Season, id: string) {
  if (!s.complete) return 99;
  if (s.champion === id) return 1;
  if (s.runnerUp === id) return 2;
  if (s.third === id) return 3;
  if (s.sacko === id) return s.owners.length;
  return s.table.findIndex((r) => r.id === id) + 1;
}
export const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export interface H2H {
  opp: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  last: Game | null;
  playoffs: string;
}
export function headToHead(id: string): H2H[] {
  const out = new Map<string, H2H>();
  for (const s of SEASONS)
    for (const g of s.games) {
      if (!g.final || (g.home !== id && g.away !== id)) continue;
      const opp = g.home === id ? g.away : g.home;
      const me = g.home === id ? g.hs : g.as;
      const them = g.home === id ? g.as : g.hs;
      const h = out.get(opp) ?? { opp, w: 0, l: 0, t: 0, pf: 0, pa: 0, last: null, playoffs: "" };
      if (me > them) h.w++;
      else if (them > me) h.l++;
      else h.t++;
      h.pf += me;
      h.pa += them;
      h.last = g;
      if (g.kind !== "reg" && g.kind !== "cons1" && g.kind !== "sacko") h.playoffs += me > them ? "W" : "L";
      out.set(opp, h);
    }
  return [...out.values()].sort((a, b) => b.w - b.l - (a.w - a.l));
}

// ---------------------------------------------------------------------------------------------------------------
// Playoff chances for the current season (a simple sample model: each team's scoring so far, normal spread)
// ---------------------------------------------------------------------------------------------------------------

export interface Odds {
  id: string;
  playoffs: number;
  bye: number;
  title: number;
}
export function playoffOdds(afterWeek: number, runs = 4000): Odds[] {
  const s = season(CURRENT);
  const r = mulberry32(afterWeek * 7919);
  const played = s.games.filter((g) => g.kind === "reg" && g.week <= afterWeek);
  const avg = new Map(s.owners.map((id) => {
    const pts = played.flatMap((g) => (g.home === id ? [g.hs] : g.away === id ? [g.as] : []));
    return [id, pts.reduce((a, b) => a + b, 0) / Math.max(1, pts.length)];
  }));
  const counts = new Map(s.owners.map((id) => [id, { p: 0, b: 0, t: 0 }]));
  const rest = s.games.filter((g) => g.kind === "reg" && g.week > afterWeek);
  const play = (a: string, b: string) => (avg.get(a)! + normal(r) * 2300 >= avg.get(b)! + normal(r) * 2300 ? a : b);
  for (let k = 0; k < runs; k++) {
    const sim: Game[] = played.map((g) => g);
    for (const g of rest) {
      const hs = Math.round(avg.get(g.home)! + normal(r) * 2300);
      const as = Math.round(avg.get(g.away)! + normal(r) * 2300);
      sim.push({ ...g, hs, as, final: true });
    }
    const t = tableFrom(s.owners, sim);
    const seeds = t.map((x) => x.id);
    seeds.slice(0, SETTINGS.playoffTeams).forEach((id) => counts.get(id)!.p++);
    seeds.slice(0, SETTINGS.byes).forEach((id) => counts.get(id)!.b++);
    const qa = play(seeds[2]!, seeds[5]!);
    const qb = play(seeds[3]!, seeds[4]!);
    const [hiQ, loQ] = seeds.indexOf(qa) < seeds.indexOf(qb) ? [qa, qb] : [qb, qa];
    const champ = play(play(seeds[0]!, loQ!), play(seeds[1]!, hiQ!));
    counts.get(champ)!.t++;
  }
  return s.owners
    .map((id) => ({ id, playoffs: counts.get(id)!.p / runs, bye: counts.get(id)!.b / runs, title: counts.get(id)!.t / runs }))
    .sort((a, b) => b.playoffs - a.playoffs || b.title - a.title);
}

// ---------------------------------------------------------------------------------------------------------------
// Articles (sample headlines on the real schedule from leagues/league-of-champs.json)
// ---------------------------------------------------------------------------------------------------------------

export const BEATS = [
  { type: "recap", label: "Weekly Recap", day: "Tue", time: "9:00 AM" },
  { type: "power-rankings", label: "Power Rankings", day: "Wed", time: "9:00 AM" },
  { type: "waiver-wire", label: "Waiver Wire", day: "Wed", time: "12:00 PM" },
  { type: "playoff-picture", label: "Playoff Picture", day: "Thu", time: "9:00 AM" },
  { type: "preview", label: "Week Preview", day: "Fri", time: "12:00 PM" },
] as const;
export type Beat = (typeof BEATS)[number]["type"];

export interface Article {
  slug: string;
  beat: Beat;
  week: number;
  date: string;
  /** Sort key (ms). */
  ts: number;
  headline: string;
  deck: string;
}
const f1 = (n: number) => (n / 100).toFixed(2);
function weekDate(week: number, dayOffset: number) {
  // The week-12 cycle starts Tue Nov 24, 2026 (week 11 recap); each earlier cycle is 7 days before.
  // dayOffset: 0 Tue, 1 Wed, 2 Thu, 3 Fri.
  const d = new Date(Date.UTC(2026, 10, 24 + (week - 12) * 7 + dayOffset));
  return { date: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }), ts: d.getTime() + dayOffset };
}
export const ARTICLES: Article[] = [];
{
  const s = season(CURRENT);
  for (let w = LIVE_WEEK - 1; w >= 6; w--) {
    const games = s.games.filter((g) => g.kind === "reg" && g.week === w);
    const big = [...games].sort((a, b) => Math.abs(b.hs - b.as) - Math.abs(a.hs - a.as))[0]!;
    const bw = winnerOf(big)!;
    const bl = loserOf(big)!;
    const table = tableFrom(s.owners, s.games.filter((g) => g.week <= w));
    // Week w's recap publishes the Tuesday after week w; week w+1's preview and the rest publish later that week.
    ARTICLES.push({
      slug: `recap-${w}`,
      beat: "recap",
      week: w,
      ...weekDate(w + 1, 0),
      headline: `${own(bw).team} rolls ${own(bl).team} by ${f1(Math.abs(big.hs - big.as))}`,
      deck: `Week ${w} in full: every score, the week's high and what it does to the table.`,
    });
    ARTICLES.push({
      slug: `power-${w}`,
      beat: "power-rankings",
      week: w,
      ...weekDate(w + 1, 1),
      headline: `Power Rankings after week ${w}: ${own(table[0]!.id).team} stays on top`,
      deck: `All ten teams ranked on record, points and form.`,
    });
    ARTICLES.push({
      slug: `waiver-${w}`,
      beat: "waiver-wire",
      week: w + 1,
      ...weekDate(w + 1, 1),
      headline: `Waiver Wire, week ${w + 1}: who to claim before Wednesday night`,
      deck: `The moves that matter for teams still chasing a seed.`,
    });
    if (w >= 7)
      ARTICLES.push({
        slug: `playoff-${w}`,
        beat: "playoff-picture",
        week: w + 1,
        ...weekDate(w + 1, 2),
        headline: `Playoff Picture: ${REG_WEEKS - w} weeks left, six seats`,
        deck: `Who is safe, who is close and who needs help.`,
      });
    ARTICLES.push({
      slug: `preview-${w + 1}`,
      beat: "preview",
      week: w + 1,
      ...weekDate(w + 1, 3),
      headline: `Week ${w + 1} preview: five games, one to watch`,
      deck: `Every matchup with each team's form and the head-to-head history.`,
    });
  }
}
ARTICLES.sort((a, b) => b.ts - a.ts);
export const beatLabel = (b: Beat) => BEATS.find((x) => x.type === b)!.label;

export type { TierKey };
