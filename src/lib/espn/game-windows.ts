/**
 * When the NFL plays: ESPN's pro schedule, grouped into sets of games, so the site can refresh just before and just
 * after each set, whatever day it falls on (Thursday, Saturday, Christmas, Monday doubleheaders, games abroad).
 *
 * A set is every kickoff within JOIN_HOURS of the set's first kickoff: Sunday's 12:00 games are one set, the 3:05
 * and 3:25 games another, Sunday night a third. Kickoffs ESPN hasn't set yet (startTimeTBD) are skipped until it does;
 * the plan is redone twice a day, so they're picked up once they're set.
 */
import { BASE } from "./client";

/** Refresh this long before a set's first kickoff (NFL inactives are out 90 minutes before). */
export const BEFORE_MIN = 60;
/** ...and this long after its last kickoff (a game takes about 3h15m; this leaves room for overtime). */
export const AFTER_MIN = 255;
/** Kickoffs this close to a set's first kickoff join that set. */
export const JOIN_HOURS = 2;

export type Kickoff = { gameId: number; period: number; at: Date; tbd: boolean };

export type GameWindow = {
  period: number;
  first: Date;
  lastKickoff: Date;
  games: number;
  /** When to refresh before and after the set. */
  before: Date;
  after: Date;
  /** The week's last set: the week's scores are complete after it. */
  lastOfPeriod: boolean;
};

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);

/** Every NFL game in the given scoring periods, once each (ESPN lists each game under both teams). */
export function parseProSchedule(raw: unknown, periods: number[]): Kickoff[] {
  const teams = asObj(asObj(raw)?.settings)?.proTeams;
  const out = new Map<number, Kickoff>();
  for (const t of Array.isArray(teams) ? teams : []) {
    const byPeriod = asObj(asObj(t)?.proGamesByScoringPeriod) ?? {};
    for (const p of periods) {
      const games = byPeriod[String(p)];
      for (const g of Array.isArray(games) ? games : []) {
        const o = asObj(g);
        const id = typeof o?.id === "number" ? o.id : null;
        const date = typeof o?.date === "number" ? o.date : null;
        if (id === null || date === null || out.has(id)) continue;
        out.set(id, { gameId: id, period: p, at: new Date(date), tbd: o?.startTimeTBD === true });
      }
    }
  }
  return [...out.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Group kickoffs into sets of games, per scoring period. TBD kickoffs are left out. */
export function gameWindows(kickoffs: Kickoff[]): GameWindow[] {
  const out: GameWindow[] = [];
  const periods = [...new Set(kickoffs.map((k) => k.period))].sort((a, b) => a - b);
  for (const p of periods) {
    const ks = kickoffs.filter((k) => k.period === p && !k.tbd).sort((a, b) => a.at.getTime() - b.at.getTime());
    const sets: Kickoff[][] = [];
    for (const k of ks) {
      const cur = sets[sets.length - 1];
      if (cur && k.at.getTime() - cur[0]!.at.getTime() <= JOIN_HOURS * 3_600_000) cur.push(k);
      else sets.push([k]);
    }
    sets.forEach((set, i) => {
      const first = set[0]!.at;
      const last = set[set.length - 1]!.at;
      out.push({
        period: p,
        first,
        lastKickoff: last,
        games: set.length,
        before: new Date(first.getTime() - BEFORE_MIN * 60_000),
        after: new Date(last.getTime() + AFTER_MIN * 60_000),
        // Only final once no TBD game of the week is still to be placed.
        lastOfPeriod: i === sets.length - 1 && !kickoffs.some((k) => k.period === p && k.tbd),
      });
    });
  }
  return out;
}

/** ESPN's NFL schedule for a season (no league or cookies needed). */
export async function fetchProSchedule(season: number, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const res = await fetchImpl(`${BASE}/seasons/${season}?view=proTeamSchedules_wl`, { headers: { Accept: "application/json", "User-Agent": "league-desk-importer" } });
  if (!res.ok) throw new Error(`ESPN pro schedule: HTTP ${res.status}`);
  return res.json();
}
