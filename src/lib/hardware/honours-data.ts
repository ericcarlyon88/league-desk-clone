/**
 * Season honours for the public pages, worked out from the same verified data the award rules use (./honours).
 *
 * Working them out reads every season's lineups, so the result is saved (site_settings "season_honours") with a
 * fingerprint of the verified seasons. Pages reuse it until a season is re-verified or a new week is checked; then
 * the next view works it out again and saves it. Also kept in memory for a minute between views.
 */
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import { verifiedSeasons } from "@/lib/data/league";
import { buildContext } from "./engine";
import { seasonHonours, managersOfTheYear, type ManagerRow, type SeasonHonours } from "./honours";

/** `final` false = the season is still being played; these are the honours so far. */
export type HonoursYear = { year: number; final: boolean; through: number; moty: ManagerRow[]; players: SeasonHonours | null };

const KEY = "season_honours";
const VERSION = 3;
const TTL_MS = 60 * 1000;
let memo: { at: number; sig: string; value: HonoursYear[] } | null = null;

async function fingerprint(db: Db): Promise<string> {
  const list = await verifiedSeasons(db);
  return `${VERSION}|` + list.map((s) => `${s.year}:${s.status}:${s.lastScoredWeek ?? ""}:${s.verifiedAt?.toISOString() ?? ""}`).join(",");
}

/** Works the honours out from scratch (oldest data first, newest season first in the result). */
export async function computeSeasonHonours(db: Db): Promise<HonoursYear[]> {
  const { seasons } = await buildContext(db);
  return seasons
    .map((s) => {
      const players = seasonHonours(s, true);
      const moty = managersOfTheYear(s, true);
      return { year: s.year, final: s.standingsThrough >= s.regularWeeks, through: Math.min(s.standingsThrough, s.regularWeeks), moty, players };
    })
    .filter((h) => h.moty.length > 0 || h.players)
    .sort((a, b) => b.year - a.year);
}

/** Newest first. Includes the season being played, marked final: false. */
export async function getSeasonHonours(db: Db): Promise<HonoursYear[]> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  const sig = await fingerprint(db);
  if (memo?.sig === sig) {
    memo.at = Date.now();
    return memo.value;
  }
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, KEY));
  const saved = row?.value as { sig: string; value: HonoursYear[] } | undefined;
  let value: HonoursYear[];
  if (saved?.sig === sig) value = saved.value;
  else {
    value = await computeSeasonHonours(db);
    const v = { sig, value };
    await db.insert(siteSettings).values({ key: KEY, value: v, updatedBy: "honours" }).onConflictDoUpdate({ target: siteSettings.key, set: { value: v, updatedBy: "honours", updatedAt: new Date() } });
  }
  memo = { at: Date.now(), sig, value };
  return value;
}

/** Finished seasons only: the honours that are awards. */
export const finalHonours = (all: HonoursYear[]) => all.filter((h) => h.final);

export type PlayerHonours = {
  mvp: number[];
  selections: { year: number; team: 1 | 2; slot: string }[];
};

/** One NFL player's honours from finished seasons, oldest first. */
export function honoursOf(all: HonoursYear[], playerId: number): PlayerHonours {
  const mvp: number[] = [];
  const selections: PlayerHonours["selections"] = [];
  for (const h of finalHonours(all)) {
    if (h.players?.mvp[0]?.playerId === playerId) mvp.push(h.year);
    for (const p of h.players?.picks ?? []) if (p.player.playerId === playerId) selections.push({ year: h.year, team: p.team, slot: p.slot });
  }
  return { mvp: mvp.sort((a, b) => a - b), selections: selections.sort((a, b) => a.year - b.year) };
}

/** Career All-League selections and MVPs for every player, finished seasons only. */
export function honourCounts(all: HonoursYear[]): Map<number, { allLeague: number; first: number; mvp: number }> {
  const m = new Map<number, { allLeague: number; first: number; mvp: number }>();
  const get = (id: number) => m.get(id) ?? m.set(id, { allLeague: 0, first: 0, mvp: 0 }).get(id)!;
  for (const h of finalHonours(all)) {
    const mv = h.players?.mvp[0];
    if (mv) get(mv.playerId).mvp++;
    for (const p of h.players?.picks ?? []) {
      const x = get(p.player.playerId);
      x.allLeague++;
      if (p.team === 1) x.first++;
    }
  }
  return m;
}

/** All-League badge tier from career selections, like the banners: 1-2, 3-4, 5 or more. */
export const allLeagueTier = (n: number): 1 | 2 | 3 => (n >= 5 ? 3 : n >= 3 ? 2 : 1);
