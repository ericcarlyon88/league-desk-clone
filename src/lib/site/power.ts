/**
 * Power Rankings: how strong each team is right now, not just its record.
 *
 * Power score (0 to 100) = weighted mix of four things, each scaled so the league's best is 1 and its worst is 0:
 *   40%  All-play win %   the share of every other team's score you beat each week (luck removed)
 *   25%  Recent form       points a game over the last 3 weeks
 *   20%  Scoring           points a game, all season
 *   15%  Record            actual win % (ties count half)
 * Regular season, verified weeks only. Movement compares with the same formula one week earlier.
 */
import { seasonStats, type ClubSeasonStats } from "@/lib/analytics/season";
import type { Game } from "@/lib/analytics/types";

export const POWER_WEIGHTS = [
  { key: "allPlay", label: "All-play win %", weight: 0.4, help: "how often you beat everyone's score each week" },
  { key: "form", label: "Last 3 weeks", weight: 0.25, help: "points a game over the last three weeks" },
  { key: "ppg", label: "Points a game", weight: 0.2, help: "points a game all season" },
  { key: "record", label: "Record", weight: 0.15, help: "actual win %" },
] as const;
type Key = (typeof POWER_WEIGHTS)[number]["key"];

export type PowerRow = {
  clubId: number;
  rank: number;
  score: number;
  /** Places up (+) or down (−) since last week; null in week 1. */
  move: number | null;
  wins: number;
  losses: number;
  ties: number;
  values: Record<Key, number>;
  ranks: Record<Key, number>;
  /** One line on why the team sits where it does. */
  why: string;
};

const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

function table(games: Game[], through: number): Omit<PowerRow, "move" | "why">[] {
  if (through < 1) return [];
  const st = seasonStats(games, through);
  if (!st.length) return [];
  const regular = games.filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= through);
  const from = Math.max(1, through - 2);
  const form = new Map<number, { pts: number; n: number }>();
  for (const g of regular) {
    if (g.matchupPeriod < from) continue;
    for (const [c, p] of [[g.homeClubId, g.homePointsCenti], [g.awayClubId!, g.awayPointsCenti]] as const) {
      const f = form.get(c) ?? { pts: 0, n: 0 };
      f.pts += p;
      f.n++;
      form.set(c, f);
    }
  }
  const val = (x: ClubSeasonStats): Record<Key, number> => {
    const ap = x.allPlayWins + x.allPlayLosses + x.allPlayTies;
    const g = x.wins + x.losses + x.ties;
    const f = form.get(x.clubId);
    return {
      allPlay: ap ? (x.allPlayWins + x.allPlayTies / 2) / ap : 0,
      form: f?.n ? f.pts / f.n / 100 : 0,
      ppg: x.weeks ? x.pointsForCenti / x.weeks / 100 : 0,
      record: g ? (x.wins + x.ties / 2) / g : 0,
    };
  };
  const vals = st.map((x) => ({ x, v: val(x) }));
  const keys = POWER_WEIGHTS.map((w) => w.key);
  const lo = {} as Record<Key, number>, hi = {} as Record<Key, number>;
  for (const k of keys) {
    lo[k] = Math.min(...vals.map((r) => r.v[k]));
    hi[k] = Math.max(...vals.map((r) => r.v[k]));
  }
  const rankOf = (k: Key, v: number) => 1 + vals.filter((r) => r.v[k] > v).length;
  const rows = vals.map(({ x, v }) => {
    const score = POWER_WEIGHTS.reduce((a, w) => a + w.weight * (hi[w.key] > lo[w.key] ? (v[w.key] - lo[w.key]) / (hi[w.key] - lo[w.key]) : 0.5), 0) * 100;
    const ranks = Object.fromEntries(keys.map((k) => [k, rankOf(k, v[k])])) as Record<Key, number>;
    return { clubId: x.clubId, rank: 0, score: Math.round(score * 10) / 10, wins: x.wins, losses: x.losses, ties: x.ties, values: v, ranks };
  });
  rows.sort((a, b) => b.score - a.score || b.values.allPlay - a.values.allPlay);
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1]!.score === r.score ? rows[i - 1]!.rank : i + 1));
  return rows;
}

function why(r: Omit<PowerRow, "move" | "why">, n: number): string {
  const parts = POWER_WEIGHTS.map((w) => ({ w, rk: r.ranks[w.key] }));
  const best = [...parts].sort((a, b) => a.rk - b.rk || b.w.weight - a.w.weight)[0]!;
  const worst = [...parts].sort((a, b) => b.rk - a.rk || b.w.weight - a.w.weight)[0]!;
  const ap = r.ranks.allPlay, rec = r.ranks.record;
  const luck = rec + 2 <= ap ? ` Record ${ord(rec)} but all-play ${ord(ap)}: luckier than they've played.` : ap + 2 <= rec ? ` All-play ${ord(ap)} but record ${ord(rec)}: better than their record.` : "";
  if (best.rk === worst.rk) return `${ord(best.rk)} in everything.${luck}`;
  const top = best.rk <= Math.ceil(n / 3) ? `${ord(best.rk)} in ${best.w.label.toLowerCase()}` : `best mark: ${ord(best.rk)} in ${best.w.label.toLowerCase()}`;
  return `${top[0]!.toUpperCase()}${top.slice(1)}; ${ord(worst.rk)} in ${worst.w.label.toLowerCase()}.${luck}`;
}

/** Power Rankings through `through` (the last verified regular-season week). */
export function powerRankings(games: Game[], through: number): PowerRow[] {
  const now = table(games, through);
  const prev = new Map(table(games, through - 1).map((r) => [r.clubId, r.rank]));
  return now.map((r) => ({ ...r, move: prev.size ? (prev.get(r.clubId) ?? r.rank) - r.rank : null, why: why(r, now.length) }));
}
