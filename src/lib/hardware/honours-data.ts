/**
 * Season honours for the public pages, worked out from the same verified data the award rules use (./honours).
 * Kept in memory for a few minutes: it reads every season's lineups, and player pages ask for it on every view.
 */
import type { Db } from "@/db/client";
import { buildContext } from "./engine";
import { seasonHonours, managersOfTheYear, type ManagerRow, type SeasonHonours } from "./honours";

export type HonoursYear = { year: number; moty: ManagerRow[]; players: SeasonHonours | null };

const TTL_MS = 5 * 60 * 1000;
let cached: { at: number; value: Promise<HonoursYear[]> } | null = null;

/** Newest first; only seasons whose regular season is verified. */
export function getSeasonHonours(db: Db): Promise<HonoursYear[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const value = buildContext(db).then(({ seasons }) =>
    seasons
      .map((s) => ({ year: s.year, moty: managersOfTheYear(s), players: seasonHonours(s) }))
      .filter((h) => h.moty.length > 0 || h.players)
      .sort((a, b) => b.year - a.year),
  );
  cached = { at: Date.now(), value };
  value.catch(() => (cached = null));
  return value;
}

export type PlayerHonours = {
  mvp: number[];
  selections: { year: number; team: 1 | 2; slot: string }[];
};

/** One NFL player's honours, oldest first. */
export function honoursOf(all: HonoursYear[], playerId: number): PlayerHonours {
  const mvp: number[] = [];
  const selections: PlayerHonours["selections"] = [];
  for (const h of all) {
    if (h.players?.mvp[0]?.playerId === playerId) mvp.push(h.year);
    for (const p of h.players?.picks ?? []) if (p.player.playerId === playerId) selections.push({ year: h.year, team: p.team, slot: p.slot });
  }
  return { mvp: mvp.sort((a, b) => a - b), selections: selections.sort((a, b) => a.year - b.year) };
}

/** All-League badge tier from career selections, like the banners: 1-2, 3-4, 5 or more. */
export const allLeagueTier = (n: number): 1 | 2 | 3 => (n >= 5 ? 3 : n >= 3 ? 2 : 1);
