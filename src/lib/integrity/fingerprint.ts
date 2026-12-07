/**
 * A fingerprint of each season's league data: a SHA-256 over every row that pages and articles read, sorted and
 * with no ids or timestamps. Two databases with the same fingerprints hold the same league data, so this proves a
 * re-import, an offline replay or a backup restore changed nothing.
 */
import { createHash } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { divisions, draftPicks, lineupEntries, matchups, players, seasons, seasonTeams, owners } from "@/db/schema";

const stable = (rows: unknown[]) => rows.map((r) => JSON.stringify(r)).sort().join("\n");

export async function seasonFingerprint(db: Db, year: number): Promise<string> {
  const [season] = await db
    .select({
      year: seasons.year, status: seasons.status, teamCount: seasons.teamCount, regularSeasonWeeks: seasons.regularSeasonWeeks,
      playoffTeams: seasons.playoffTeams, lastScoredWeek: seasons.lastScoredWeek, championClubId: seasons.championClubId,
      lineupCoverage: seasons.lineupCoverage, verified: seasons.verifiedAt,
    })
    .from(seasons)
    .where(eq(seasons.year, year));
  const teams = await db
    .select({ t: seasonTeams, owner: owners.espnMemberId })
    .from(seasonTeams)
    .leftJoin(owners, eq(owners.id, seasonTeams.ownerId))
    .where(eq(seasonTeams.season, year));
  const games = await db.select().from(matchups).where(eq(matchups.season, year)).orderBy(asc(matchups.espnMatchupId));
  const lines = await db
    .select({ l: lineupEntries, name: players.fullName, pos: players.position })
    .from(lineupEntries)
    .innerJoin(players, eq(players.id, lineupEntries.playerId))
    .where(eq(lineupEntries.season, year));
  const picks = await db.select().from(draftPicks).where(eq(draftPicks.season, year));
  const divs = await db.select().from(divisions).where(eq(divisions.season, year));

  const h = createHash("sha256");
  h.update(JSON.stringify({ ...season, verified: Boolean(season?.verified) }));
  // owner_id is a local serial; the ESPN member id is what identifies the person.
  h.update(stable(teams.map(({ t, owner }) => ({ ...t, ownerId: undefined, owner }))));
  // A stat correction counts only when there is one, so seasons without any keep the fingerprint they had before
  // the columns existed.
  h.update(stable(games.map((g) => ({ ...g, id: undefined, homeStatCorrectionCenti: g.homeStatCorrectionCenti ?? undefined, awayStatCorrectionCenti: g.awayStatCorrectionCenti ?? undefined }))));
  h.update(stable(lines.map(({ l, name, pos }) => ({ ...l, name, pos }))));
  h.update(stable(picks));
  h.update(stable(divs));
  return h.digest("hex");
}

export async function allFingerprints(db: Db): Promise<Map<number, string>> {
  const years = (await db.select({ year: seasons.year }).from(seasons).orderBy(asc(seasons.year))).map((r) => r.year);
  const out = new Map<number, string>();
  for (const y of years) out.set(y, await seasonFingerprint(db, y));
  return out;
}

export function compareFingerprints(a: Map<number, string>, b: Map<number, string>): { year: number; same: boolean }[] {
  const years = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
  return years.map((year) => ({ year, same: a.get(year) !== undefined && a.get(year) === b.get(year) }));
}
