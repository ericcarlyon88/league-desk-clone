/**
 * Names for players that ESPN's old box scores left unnamed ("Player 9588"). They are looked up in ESPN's player
 * pool (view=kona_player_info filtered by id), first in the season the player appeared, then in the current season.
 * A name is only ever taken from ESPN; a team defense ESPN can't find is named from its pro team id, which is
 * built into its player id. Anything still unknown keeps its placeholder and is reported.
 */
import { asc, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { draftPicks, lineupEntries, players } from "@/db/schema";
import { POSITION_LABEL, type PlayerRow } from "@/lib/espn/normalize";

/** Postgres regex for the placeholder name normalize gives a player ESPN didn't name. */
export const PLACEHOLDER_SQL = "^Player -?[0-9]+$";
export const isPlaceholder = (name: string) => /^Player -?\d+$/.test(name);

export const PLAYER_INFO_QUERY = "view=kona_player_info";
export const playerFilterHeader = (ids: number[]) => ({
  "X-Fantasy-Filter": JSON.stringify({ players: { filterIds: { value: ids }, limit: ids.length } }),
});

/** ESPN pro team ids → team names, as ESPN names its D/ST entries today. */
const PRO_TEAM: Record<number, string> = {
  1: "Falcons", 2: "Bills", 3: "Bears", 4: "Bengals", 5: "Browns", 6: "Cowboys", 7: "Broncos", 8: "Lions",
  9: "Packers", 10: "Titans", 11: "Colts", 12: "Chiefs", 13: "Raiders", 14: "Rams", 15: "Dolphins", 16: "Vikings",
  17: "Patriots", 18: "Saints", 19: "Giants", 20: "Jets", 21: "Eagles", 22: "Cardinals", 23: "Steelers",
  24: "Chargers", 25: "49ers", 26: "Seahawks", 27: "Buccaneers", 28: "Washington", 29: "Panthers", 30: "Jaguars",
  33: "Ravens", 34: "Texans",
};

/** A team defense's name from its id (-16000 - pro team id), or null when the id isn't one. */
export function defenseFromId(id: number): PlayerRow | null {
  const team = id <= -16000 ? PRO_TEAM[-16000 - id] : undefined;
  return team ? { id, fullName: `${team} D/ST`, position: "D/ST" } : null;
}

/** Reads a kona_player_info response: { players: [{ id, player: { fullName, defaultPositionId } }] }. */
export function parsePlayerInfo(raw: unknown): PlayerRow[] {
  const list = (raw as { players?: unknown })?.players;
  if (!Array.isArray(list)) return [];
  return list.flatMap((row) => {
    const wrap = (row ?? {}) as { id?: unknown; player?: { id?: unknown; fullName?: unknown; defaultPositionId?: unknown } };
    const id = typeof wrap.id === "number" ? wrap.id : typeof wrap.player?.id === "number" ? wrap.player.id : null;
    const name = typeof wrap.player?.fullName === "string" ? wrap.player.fullName.trim() : "";
    if (id === null || !name || isPlaceholder(name)) return [];
    const pos = typeof wrap.player?.defaultPositionId === "number" ? (POSITION_LABEL[wrap.player.defaultPositionId] ?? null) : null;
    return [{ id, fullName: name, position: pos ?? (id <= -16000 ? "D/ST" : null) }];
  });
}

/** Unnamed players and the first season each appeared in a lineup or a draft. */
export async function unnamedPlayers(db: Db): Promise<{ id: number; season: number | null }[]> {
  const rows = await db
    .select({
      id: players.id,
      season: sql<number | null>`least((select min(${lineupEntries.season}) from ${lineupEntries} where ${lineupEntries.playerId} = ${players.id}), (select min(${draftPicks.season}) from ${draftPicks} where ${draftPicks.playerId} = ${players.id}))`,
    })
    .from(players)
    .where(sql`${players.fullName} ~ ${PLACEHOLDER_SQL}`)
    .orderBy(asc(players.id));
  return rows.map((r) => ({ id: r.id, season: r.season === null ? null : Number(r.season) }));
}

/** Asks ESPN's player pool for these ids in one season; null when that season can't be read. */
export type PlayerLookup = (season: number, ids: number[]) => Promise<unknown | null>;

export type NameResult = { named: PlayerRow[]; missing: number[] };

/** Looks up every unnamed player and writes the names found. Only placeholder names are ever changed. */
/** One player from ESPN's general NFL athlete record (any era, not only the fantasy pool); null if unknown. */
export type AthleteLookup = (id: number) => Promise<unknown | null>;

const ATHLETE_POSITION: Record<string, string> = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", K: "K", PK: "K" };

/** Reads site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/<id>: { athlete: { id, displayName, position } }. */
export function parseAthlete(id: number, raw: unknown): PlayerRow | null {
  const a = ((raw as { athlete?: unknown })?.athlete ?? raw) as { id?: unknown; displayName?: unknown; fullName?: unknown; position?: { abbreviation?: unknown } };
  if (!a || String(a.id) !== String(id)) return null;
  const name = typeof a.displayName === "string" ? a.displayName.trim() : typeof a.fullName === "string" ? a.fullName.trim() : "";
  if (!name || isPlaceholder(name)) return null;
  const abbr = typeof a.position?.abbreviation === "string" ? a.position.abbreviation.toUpperCase() : "";
  return { id, fullName: name, position: ATHLETE_POSITION[abbr] ?? null };
}

export async function resolvePlayerNames(db: Db, lookup: PlayerLookup, currentSeason: number, athlete?: AthleteLookup): Promise<NameResult> {
  const todo = await unnamedPlayers(db);
  const found = new Map<number, PlayerRow>();
  const ask = async (season: number, ids: number[]) => {
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      const raw = await lookup(season, batch);
      for (const p of raw ? parsePlayerInfo(raw) : []) if (batch.includes(p.id) && !found.has(p.id)) found.set(p.id, p);
    }
  };

  const bySeason = new Map<number, number[]>();
  for (const t of todo) bySeason.set(t.season ?? currentSeason, [...(bySeason.get(t.season ?? currentSeason) ?? []), t.id]);
  for (const [season, ids] of [...bySeason].sort((a, b) => a[0] - b[0])) await ask(season, ids);
  const left = todo.map((t) => t.id).filter((id) => !found.has(id));
  if (left.length) await ask(currentSeason, left);
  for (const t of todo) {
    const d = !found.has(t.id) ? defenseFromId(t.id) : null;
    if (d) found.set(t.id, d);
  }
  // Players who have left the league's fantasy pool (retired) are still in ESPN's NFL athlete records.
  if (athlete) {
    for (const t of todo) {
      if (found.has(t.id) || t.id < 0) continue;
      const p = parseAthlete(t.id, await athlete(t.id));
      if (p) found.set(t.id, p);
    }
  }

  const named = [...found.values()];
  for (const p of named) {
    await db
      .update(players)
      .set({ fullName: p.fullName, position: sql`coalesce(${players.position}, ${p.position})` })
      .where(sql`${players.id} = ${p.id} and ${players.fullName} ~ ${PLACEHOLDER_SQL}`);
  }
  return { named, missing: todo.map((t) => t.id).filter((id) => !found.has(id)) };
}
