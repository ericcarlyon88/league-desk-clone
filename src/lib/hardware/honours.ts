/**
 * Season honours: Season MVP (by Wins Added), Manager of the Year and the All-League First and Second Teams.
 * Pure: one verified season in, the honours out. Shared by the award rules and the Season honours and player pages.
 *
 * - Only regular-season weeks, and only sides whose lineup is complete, count for players.
 * - Wins Added: each week a player started, swap him for a typical starter at his position that week (the score at
 *   place teamCount × k among that week's starters at the position, k = 2 for RB and WR, 1 otherwise) and measure how
 *   much his team's all-play win share against every other score that week drops. Summed over the season.
 * - MVP: quarterbacks, running backs, receivers and tight ends only. The most valuable defence is a note.
 * - All-League: by points in weeks started. Each team is 1 QB, 2 RB, 3 WR, 1 TE, 1 FLEX, 1 K, 1 D/ST. FLEX is the
 *   most FLEX-slot points by a back, receiver or tight end not already picked at his position (seasons with slot data).
 * - Credit: All-League picks go to the club he scored the most started points for; MVP to the club he added the most
 *   wins for.
 */
import { seasonStats } from "@/lib/analytics/season";
import type { SeasonCtx } from "./rules/types";
import { regularDone } from "./rules/util";
import { lineupStatus, playerPointsUsable } from "@/lib/data/lineup-status";

export type HonourPlayer = {
  playerId: number;
  name: string;
  position: string;
  /** Started points, hundredths. */
  pts: number;
  /** Wins added, in wins (rounded to hundredths). */
  wa: number;
  /** Wins that would have been losses without him. */
  swing: number;
  weeks: number;
  /** FLEX-slot points (hundredths) and starts. */
  flex: number;
  flexWeeks: number;
  /** Club credited for All-League (most started points) and for MVP (most wins added). */
  clubId: number;
  mvpClubId: number;
};

export type Slot = "QB" | "RB" | "WR" | "TE" | "FLEX" | "K" | "D/ST";
export const TEAM_SLOTS: Slot[] = ["QB", "RB", "WR", "TE", "FLEX", "K", "D/ST"];
const PER: Record<Exclude<Slot, "FLEX">, number> = { QB: 1, RB: 2, WR: 3, TE: 1, K: 1, "D/ST": 1 };
const REPL_K: Record<string, number> = { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, "D/ST": 1 };
const MVP_POS = new Set(["QB", "RB", "WR", "TE"]);

export type Pick = { slot: Slot; team: 1 | 2; player: HonourPlayer };
export type ManagerRow = { clubId: number; ranks: [number, number, number]; avg: number; wins: number; losses: number; ties: number; pointsForCenti: number };

export type PlayerValue = { playerId: number; clubId: number; name: string; position: string; wa: number; pts: number; weeks: number };

/** The week's most valuable player (QB/RB/WR/TE), by Wins Added that week alone. */
export type WeekStar = { week: number; playerId: number; name: string; position: string; clubId: number; pts: number; wa: number; swing: boolean };

export type SeasonHonours = {
  year: number;
  /** False while the regular season is still being played: the honours so far, not awards. */
  final: boolean;
  /** Last regular-season week counted. */
  through: number;
  weekStars: WeekStar[];
  /** What each player was worth to each team he started for (every position): wins added, points, starts. */
  values: PlayerValue[];
  /** Top three by wins added (QB/RB/WR/TE); [0] is the MVP. */
  mvp: HonourPlayer[];
  /** Every QB, RB, WR and TE who started, by wins added (MVP order). Used by the player awards (./player-awards). */
  skill: HonourPlayer[];
  /** Top two; [0] is Manager of the Year. */
  moty: ManagerRow[];
  picks: Pick[];
  flexAvailable: boolean;
  /** Best points per FLEX start (3+ starts), top three. */
  flexLeaders: HonourPlayer[];
  /** The defence that added the most wins. */
  dst: HonourPlayer | null;
};

/** Best average rank across wins, points for and all-play wins (shared ranks on ties), then points for. Top two. */
export function managersOfTheYear(s: SeasonCtx, partial = false): ManagerRow[] {
  if (!regularDone(s) && !(partial && s.standingsThrough >= 1)) return [];
  const st = seasonStats(s.games, s.standingsThrough);
  const ranker = (f: (x: (typeof st)[number]) => number) => {
    const o = [...st].sort((a, b) => f(b) - f(a));
    return (c: number) => o.findIndex((x) => f(x) === f(o.find((y) => y.clubId === c)!)) + 1;
  };
  const rW = ranker((x) => x.wins + x.ties / 2), rP = ranker((x) => x.pointsForCenti), rA = ranker((x) => x.allPlayWins + x.allPlayTies / 2);
  return st
    .map((x) => {
      const ranks: [number, number, number] = [rW(x.clubId), rP(x.clubId), rA(x.clubId)];
      return { clubId: x.clubId, ranks, avg: (ranks[0] + ranks[1] + ranks[2]) / 3, wins: x.wins, losses: x.losses, ties: x.ties, pointsForCenti: x.pointsForCenti };
    })
    .sort((a, b) => a.avg - b.avg || b.pointsForCenti - a.pointsForCenti)
    .slice(0, 2);
}

export const honoursReady = (s: SeasonCtx, partial = false) => (regularDone(s) || (partial && s.standingsThrough >= 1)) && !!s.lines && s.lines.length > 0;

/** `partial`: also work out a season still in progress, through its last verified week (shown as "so far"). */
export function seasonHonours(s: SeasonCtx, partial = false): SeasonHonours | null {
  if (!honoursReady(s, partial)) return null;
  const score = new Map<string, number>(), opp = new Map<string, number>(), ok = new Set<string>();
  const weekScores = new Map<number, number[]>();
  for (const g of s.games) {
    if (g.isPlayoff || g.matchupPeriod > s.standingsThrough || g.awayClubId == null) continue;
    const w = g.matchupPeriod;
    const two = [
      [g.homeClubId, g.homePointsCenti, g.awayPointsCenti, lineupStatus(g.homeLineupComplete)],
      [g.awayClubId, g.awayPointsCenti, g.homePointsCenti, lineupStatus(g.awayLineupComplete)],
    ] as const;
    for (const [c, sc, o, lineup] of two) {
      score.set(`${w}:${c}`, sc);
      opp.set(`${w}:${c}`, o);
      if (playerPointsUsable(lineup)) ok.add(`${w}:${c}`);
      const arr = weekScores.get(w);
      if (arr) arr.push(sc);
      else weekScores.set(w, [sc]);
    }
  }
  const started = (s.lines ?? []).filter((l) => l.started && l.position && REPL_K[l.position] && ok.has(`${l.week}:${l.clubId}`));
  if (!started.length) return null;

  const byWP = new Map<string, number[]>();
  for (const l of started) {
    const k = `${l.week}:${l.position}`;
    const arr = byWP.get(k);
    if (arr) arr.push(l.pts);
    else byWP.set(k, [l.pts]);
  }
  const repl = new Map<string, number>();
  for (const [k, v] of byWP) {
    v.sort((a, b) => b - a);
    const pos = k.slice(k.indexOf(":") + 1);
    repl.set(k, v[Math.min(v.length - 1, s.teamCount * REPL_K[pos]! - 1)]!);
  }
  const allPlay = (mine: number, others: number[]) => (others.length ? others.reduce((a, o) => a + (mine > o ? 1 : mine === o ? 0.5 : 0), 0) / others.length : 0);

  type Acc = { name: string; position: string; pts: number; wa: number; swing: number; weeks: number; flex: number; flexWeeks: number; byWa: Map<number, number>; byPts: Map<number, number>; byWeeks: Map<number, number> };
  const tot = new Map<number, Acc>();
  const stars = new Map<number, WeekStar>();
  for (const l of started) {
    const key = `${l.week}:${l.clubId}`;
    const S = score.get(key)!;
    const others = [...weekScores.get(l.week)!];
    others.splice(others.indexOf(S), 1);
    const delta = l.pts - repl.get(`${l.week}:${l.position}`)!;
    const wa = allPlay(S, others) - allPlay(S - delta, others);
    const o = opp.get(key)!;
    if (MVP_POS.has(l.position!)) {
      const cur = stars.get(l.week);
      if (!cur || wa > cur.wa || (wa === cur.wa && l.pts > cur.pts)) stars.set(l.week, { week: l.week, playerId: l.playerId, name: l.name, position: l.position!, clubId: l.clubId, pts: l.pts, wa: Math.round(wa * 100) / 100, swing: S > o && S - delta < o });
    }
    const t = tot.get(l.playerId) ?? { name: l.name, position: l.position!, pts: 0, wa: 0, swing: 0, weeks: 0, flex: 0, flexWeeks: 0, byWa: new Map(), byPts: new Map(), byWeeks: new Map() };
    t.pts += l.pts;
    t.wa += wa;
    t.swing += S > o && S - delta < o ? 1 : 0;
    t.weeks++;
    if (l.slot === "FLEX") {
      t.flex += l.pts;
      t.flexWeeks++;
    }
    t.byWa.set(l.clubId, (t.byWa.get(l.clubId) ?? 0) + wa);
    t.byPts.set(l.clubId, (t.byPts.get(l.clubId) ?? 0) + l.pts);
    t.byWeeks.set(l.clubId, (t.byWeeks.get(l.clubId) ?? 0) + 1);
    tot.set(l.playerId, t);
  }
  const top = (m: Map<number, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
  const rows: HonourPlayer[] = [...tot.entries()].map(([playerId, t]) => ({
    playerId,
    name: t.name,
    position: t.position,
    pts: t.pts,
    wa: Math.round(t.wa * 100) / 100,
    swing: t.swing,
    weeks: t.weeks,
    flex: t.flex,
    flexWeeks: t.flexWeeks,
    clubId: top(t.byPts),
    mvpClubId: top(t.byWa),
  }));
  const byPts = (a: HonourPlayer, b: HonourPlayer) => b.pts - a.pts || b.wa - a.wa || a.playerId - b.playerId;
  const byWa = (a: HonourPlayer, b: HonourPlayer) => b.wa - a.wa || b.pts - a.pts || a.playerId - b.playerId;

  const picks: Pick[] = [];
  for (const [pos, k] of Object.entries(PER) as [Exclude<Slot, "FLEX">, number][]) {
    const r = rows.filter((x) => x.position === pos).sort(byPts);
    r.slice(0, k).forEach((player) => picks.push({ slot: pos, team: 1, player }));
    r.slice(k, 2 * k).forEach((player) => picks.push({ slot: pos, team: 2, player }));
  }
  const picked = new Set(picks.map((x) => x.player.playerId));
  const flex = rows.filter((x) => x.flexWeeks > 0 && MVP_POS.has(x.position) && !picked.has(x.playerId)).sort((a, b) => b.flex - a.flex || byPts(a, b));
  if (flex[0]) picks.push({ slot: "FLEX", team: 1, player: flex[0] });
  if (flex[1]) picks.push({ slot: "FLEX", team: 2, player: flex[1] });
  picks.sort((a, b) => a.team - b.team || TEAM_SLOTS.indexOf(a.slot) - TEAM_SLOTS.indexOf(b.slot));

  const moty = managersOfTheYear(s, partial);
  const skill = rows.filter((x) => MVP_POS.has(x.position)).sort(byWa);

  return {
    year: s.year,
    final: regularDone(s),
    through: Math.min(s.standingsThrough, s.regularWeeks),
    weekStars: [...stars.values()].sort((a, b) => a.week - b.week),
    values: [...tot.entries()].flatMap(([playerId, t]) => [...t.byWa.entries()].map(([clubId, wa]) => ({ playerId, clubId, name: t.name, position: t.position, wa: Math.round(wa * 100) / 100, pts: t.byPts.get(clubId) ?? 0, weeks: t.byWeeks.get(clubId) ?? 0 }))),
    mvp: skill.slice(0, 3),
    skill,
    moty,
    picks,
    flexAvailable: flex.length > 0,
    flexLeaders: rows.filter((x) => x.flexWeeks >= 3).sort((a, b) => b.flex / b.flexWeeks - a.flex / a.flexWeeks).slice(0, 3),
    dst: rows.filter((x) => x.position === "D/ST").sort(byWa)[0] ?? null,
  };
}
