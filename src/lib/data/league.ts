/**
 * The only way pages and articles read league data. Every function here returns verified seasons only, so nothing
 * unverified can reach the site.
 */
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { draftPicks, lineupEntries, matchups, owners, players, seasons, seasonTeams } from "@/db/schema";
import type { Game, Lineup } from "@/lib/analytics/types";

export class SeasonNotVerified extends Error {
  constructor(public year: number) {
    super(`Season ${year} is not verified`);
  }
}

export async function verifiedSeasons(db: Db) {
  return db.select().from(seasons).where(isNotNull(seasons.verifiedAt)).orderBy(desc(seasons.year));
}

export type TeamRow = {
  clubId: number;
  name: string;
  abbrev: string | null;
  ownerId: number | null;
  ownerName: string | null;
  divisionId: number | null;
  playoffSeed: number | null;
  finalRank: number | null;
};

export async function seasonTeamsOf(db: Db, year: number): Promise<TeamRow[]> {
  return db
    .select({
      clubId: seasonTeams.clubId,
      name: seasonTeams.name,
      abbrev: seasonTeams.abbrev,
      ownerId: seasonTeams.ownerId,
      ownerName: owners.displayName,
      divisionId: seasonTeams.divisionId,
      playoffSeed: seasonTeams.playoffSeed,
      finalRank: seasonTeams.finalRank,
    })
    .from(seasonTeams)
    .leftJoin(owners, eq(owners.id, seasonTeams.ownerId))
    .where(eq(seasonTeams.season, year));
}

export async function gamesOf(db: Db, year?: number): Promise<Game[]> {
  const q = db.select().from(matchups);
  const rows = await (year === undefined ? q : q.where(eq(matchups.season, year))).orderBy(asc(matchups.season), asc(matchups.matchupPeriod));
  return rows;
}

export async function loadSeason(db: Db, year: number) {
  const [season] = await db.select().from(seasons).where(eq(seasons.year, year));
  if (!season?.verifiedAt) throw new SeasonNotVerified(year);
  const [teams, games] = await Promise.all([seasonTeamsOf(db, year), gamesOf(db, year)]);
  const slotCounts =
    (season.settings as { rosterSettings?: { lineupSlotCounts?: Record<string, number> } } | null)?.rosterSettings?.lineupSlotCounts ?? {};
  return { season, teams, games, slotCounts };
}

export async function lineupsOf(db: Db, year: number): Promise<Lineup[]> {
  return db
    .select({
      scoringPeriod: lineupEntries.scoringPeriod,
      clubId: lineupEntries.clubId,
      playerId: lineupEntries.playerId,
      slot: lineupEntries.slot,
      started: lineupEntries.started,
      pointsCenti: lineupEntries.pointsCenti,
      position: players.position,
    })
    .from(lineupEntries)
    .innerJoin(players, eq(players.id, lineupEntries.playerId))
    .where(eq(lineupEntries.season, year));
}

export async function picksOf(db: Db, year: number) {
  return db
    .select({
      overallPick: draftPicks.overallPick,
      round: draftPicks.round,
      clubId: draftPicks.clubId,
      playerId: draftPicks.playerId,
      playerName: players.fullName,
      position: players.position,
    })
    .from(draftPicks)
    .innerJoin(players, eq(players.id, draftPicks.playerId))
    .where(eq(draftPicks.season, year))
    .orderBy(asc(draftPicks.overallPick));
}

/** Everything the owner pages need, across verified seasons only. */
export async function allVerified(db: Db) {
  const ss = await verifiedSeasons(db);
  const years = new Set(ss.map((s) => s.year));
  const teams = (await db
    .select({ season: seasonTeams.season, clubId: seasonTeams.clubId, ownerId: seasonTeams.ownerId, name: seasonTeams.name, playoffSeed: seasonTeams.playoffSeed })
    .from(seasonTeams)
    .innerJoin(seasons, and(eq(seasons.year, seasonTeams.season), isNotNull(seasons.verifiedAt))));
  const games = (await gamesOf(db)).filter((g) => years.has(g.season));
  const ownerRows = await db.select().from(owners);
  return { seasons: ss, teams, games, owners: ownerRows };
}
