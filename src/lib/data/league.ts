/**
 * The only way pages and articles read league data. Every function here returns verified seasons only, so nothing
 * unverified can reach the site.
 */
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { draftPicks, lineupEntries, matchups, owners, players, seasons, seasonTeams, transactions } from "@/db/schema";
import type { Game, Lineup } from "@/lib/analytics/types";
import type { EspnTeamExtras } from "@/db/schema";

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
  espnExtras: EspnTeamExtras | null;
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
      espnExtras: seasonTeams.espnExtras,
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

/** One verified season's lineup lines with player names, optionally for one scoring period. */
export async function namedLineupsOf(db: Db, year: number, scoringPeriod?: number) {
  const [season] = await db.select({ verifiedAt: seasons.verifiedAt }).from(seasons).where(eq(seasons.year, year));
  if (!season?.verifiedAt) throw new SeasonNotVerified(year);
  const where = scoringPeriod === undefined ? eq(lineupEntries.season, year) : and(eq(lineupEntries.season, year), eq(lineupEntries.scoringPeriod, scoringPeriod));
  return db
    .select({
      scoringPeriod: lineupEntries.scoringPeriod,
      clubId: lineupEntries.clubId,
      playerId: lineupEntries.playerId,
      slot: lineupEntries.slot,
      started: lineupEntries.started,
      pointsCenti: lineupEntries.pointsCenti,
      projectedCenti: lineupEntries.projectedCenti,
      position: players.position,
      name: players.fullName,
    })
    .from(lineupEntries)
    .innerJoin(players, eq(players.id, lineupEntries.playerId))
    .where(where);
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
      autoDrafted: draftPicks.autoDrafted,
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

/**
 * A season's adds, drops and trades, only when they agree with ESPN's own per-team counts (checked on import).
 * Otherwise null: the site says the moves aren't available rather than showing a list that may be short.
 */
export async function transactionsOf(db: Db, year: number) {
  const [season] = await db.select({ verifiedAt: seasons.verifiedAt, verification: seasons.verification }).from(seasons).where(eq(seasons.year, year));
  if (!season?.verifiedAt) throw new SeasonNotVerified(year);
  const check = (season.verification as { transactions?: { status?: string } } | null)?.transactions;
  if (check?.status !== "matches") return null;
  const rows = await db.select().from(transactions).where(eq(transactions.season, year)).orderBy(asc(transactions.processedAt), asc(transactions.id));
  const ids = [...new Set(rows.flatMap((t) => (t.items as { playerId: number }[]).map((i) => i.playerId)))];
  const names = new Map(
    ids.length ? (await db.select({ id: players.id, name: players.fullName, position: players.position }).from(players)).filter((p) => ids.includes(p.id)).map((p) => [p.id, p]) : [],
  );
  return rows.map((t) => ({
    ...t,
    items: (t.items as { playerId: number; action: string; fromClubId: number | null; toClubId: number | null }[]).map((i) => ({
      ...i,
      playerName: names.get(i.playerId)?.name ?? null,
      position: names.get(i.playerId)?.position ?? null,
    })),
  }));
}

/**
 * Every lineup line of every verified season, for the Players pages. Weeks beyond what the verifier confirmed are
 * filtered out by the caller (the league model knows each season's decided weeks).
 */
export async function allPlayerLines(db: Db) {
  return db
    .select({
      season: lineupEntries.season,
      week: lineupEntries.scoringPeriod,
      clubId: lineupEntries.clubId,
      playerId: lineupEntries.playerId,
      slot: lineupEntries.slot,
      started: lineupEntries.started,
      pointsCenti: lineupEntries.pointsCenti,
      projectedCenti: lineupEntries.projectedCenti,
    })
    .from(lineupEntries)
    .innerJoin(seasons, and(eq(seasons.year, lineupEntries.season), isNotNull(seasons.verifiedAt)));
}

/** Names and positions of every player who has a lineup line or a draft pick in a verified season. */
export async function playerDirectory(db: Db) {
  return db.select({ id: players.id, name: players.fullName, position: players.position }).from(players);
}

/** Every draft pick of every verified season. */
export async function allPicks(db: Db) {
  return db
    .select({ season: draftPicks.season, overallPick: draftPicks.overallPick, round: draftPicks.round, roundPick: draftPicks.roundPick, clubId: draftPicks.clubId, playerId: draftPicks.playerId, autoDrafted: draftPicks.autoDrafted, keeper: draftPicks.keeper })
    .from(draftPicks)
    .innerJoin(seasons, and(eq(seasons.year, draftPicks.season), isNotNull(seasons.verifiedAt)))
    .orderBy(asc(draftPicks.season), asc(draftPicks.overallPick));
}
