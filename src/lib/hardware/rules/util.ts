/** Small helpers shared by the award rules. */
import type { Game } from "@/lib/analytics/types";
import { seasonStats } from "@/lib/analytics/season";
import { optimalLineup } from "@/lib/analytics/lineup-efficiency";
import type { Draft, Line, SeasonCtx, Step } from "./types";

/** "1,234.56" from hundredths. */
export function p(centi: number): string {
  const neg = centi < 0;
  const a = Math.abs(centi);
  const whole = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "−" : ""}${whole}.${String(a % 100).padStart(2, "0")}`;
}

export const ownerOf = (s: SeasonCtx, clubId: number) => s.teams.find((t) => t.clubId === clubId)?.ownerId ?? null;

export function grant(s: SeasonCtx, awardId: string, clubId: number, reason: string, opts: { week?: number | null; step?: Step | null; rivalOwnerId?: number | null; playerId?: number | null } = {}): Draft {
  const d: Draft = { awardId, step: opts.step ?? null, season: s.year, week: opts.week ?? null, clubId, ownerId: ownerOf(s, clubId), rivalOwnerId: opts.rivalOwnerId ?? null, reason };
  if (opts.playerId != null) d.playerId = opts.playerId;
  return d;
}

/** Every item tied for the best value (exact ties share). */
export function best<T>(xs: T[], value: (x: T) => number, dir: "max" | "min" = "max"): T[] {
  if (!xs.length) return [];
  const vals = xs.map(value);
  const target = dir === "max" ? Math.max(...vals) : Math.min(...vals);
  return xs.filter((_, i) => vals[i] === target);
}

export const regularGames = (s: SeasonCtx, through = s.standingsThrough) => s.games.filter((g) => !g.isPlayoff && g.matchupPeriod <= Math.min(through, s.regularWeeks));
export const winnersBracket = (s: SeasonCtx) => s.games.filter((g) => g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null));

export type Side = { g: Game; club: number; opp: number; for: number; against: number; won: boolean; lost: boolean; complete: boolean | null };
export function sides(g: Game): [Side, Side] {
  const a = g.awayClubId!;
  return [
    { g, club: g.homeClubId, opp: a, for: g.homePointsCenti, against: g.awayPointsCenti, won: g.winner === "home", lost: g.winner === "away", complete: g.homeLineupComplete },
    { g, club: a, opp: g.homeClubId, for: g.awayPointsCenti, against: g.homePointsCenti, won: g.winner === "away", lost: g.winner === "home", complete: g.awayLineupComplete },
  ];
}

/** Stats over the full verified regular season (only meaningful for season awards once standingsThrough = regularWeeks). */
export const statsOf = (s: SeasonCtx) => seasonStats(s.games, s.standingsThrough);

export const regularDone = (s: SeasonCtx) => s.standingsThrough >= s.regularWeeks;

/** The championship game: the winners-bracket game with two teams in the bracket's last week. */
export function finalOf(s: SeasonCtx): Game | undefined {
  const wb = winnersBracket(s);
  if (!wb.length) return undefined;
  const last = Math.max(...wb.map((g) => g.matchupPeriod));
  const finals = wb.filter((g) => g.matchupPeriod === last);
  return finals.length === 1 ? finals[0] : undefined;
}

export const winnerOf = (g: Game) => (g.winner === "home" ? g.homeClubId : g.winner === "away" ? g.awayClubId! : null);
export const loserOf = (g: Game) => (g.winner === "home" ? g.awayClubId! : g.winner === "away" ? g.homeClubId : null);
export const madePlayoffs = (s: SeasonCtx, clubId: number) => {
  const t = s.teams.find((x) => x.clubId === clubId);
  return !!t && t.seed != null && t.seed <= s.playoffTeams;
};

/** Lines for one side, only when that side's lineup is complete. */
export function sideLines(s: SeasonCtx, week: number, clubId: number, complete: boolean | null): Line[] | null {
  if (!s.lines || complete === false) return null;
  const xs = s.lines.filter((l) => l.week === week && l.clubId === clubId);
  return xs.length ? xs : null;
}

export function linesIndex(s: SeasonCtx): Map<string, Line[]> {
  const m = new Map<string, Line[]>();
  for (const l of s.lines ?? []) {
    const k = `${l.week}:${l.clubId}`;
    const arr = m.get(k);
    if (arr) arr.push(l);
    else m.set(k, [l]);
  }
  return m;
}

export function optimalOf(lines: Line[], slotCounts: Record<string, number>): number {
  const roster = lines.map((l) => ({ scoringPeriod: l.week, clubId: l.clubId, playerId: l.playerId, slot: l.slot, started: l.started, pointsCenti: l.pts, position: l.position }));
  const actual = lines.filter((l) => l.started).reduce((a, l) => a + l.pts, 0);
  return Math.max(actual, optimalLineup(roster, slotCounts));
}

/** Starting slots in the league's lineup (bench 20 and IR 21 excluded). */
export const startingSlots = (slotCounts: Record<string, number>) =>
  Object.entries(slotCounts).filter(([id, n]) => n > 0 && id !== "20" && id !== "21").reduce((a, [, n]) => a + n, 0);

/** Every side of every game in a season is complete (needed to compare player totals across teams). */
export const allComplete = (s: SeasonCtx, through = s.standingsThrough) =>
  regularGames(s, through).every((g) => g.homeLineupComplete === true && g.awayLineupComplete === true);

/** Scores of every team that played in a week (any game), high to low. */
export function weekTable(s: SeasonCtx, week: number): Side[] {
  return s.games.filter((g) => g.matchupPeriod === week).flatMap((g) => sides(g)).sort((a, b) => b.for - a.for);
}

export const weeksOf = (s: SeasonCtx) => [...new Set(s.games.map((g) => g.matchupPeriod))].sort((a, b) => a - b);
