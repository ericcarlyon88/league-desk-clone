/**
 * Stores the hand-filled lineup sheet. Each team-week is checked against the database before anything is saved:
 * its fills are kept only if ESPN's starters plus the fills add up exactly to the score. The importer then applies
 * the kept fills (and checks them again) on every import, so a re-import never loses them.
 */
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { auditLog, lineupEntries, manualLineupFills, matchups, players, seasons } from "@/db/schema";
import { checkSide, type SideFill } from "./manual-lineups";

/** Players added by hand (not ESPN ids) get ids from here down, clear of ESPN's (team defenses are -16000 to -16034). */
export const MANUAL_PLAYER_BASE = -1_000_000;

export type SideOutcome = {
  season: number;
  week: number;
  clubId: number;
  result: "accepted" | "not-on-espn" | "rejected";
  reason?: string;
  lines: number[];
};

async function playerIdFor(db: Db, name: string, position: string): Promise<number> {
  const same = await db
    .select({ id: players.id })
    .from(players)
    .where(sql`lower(${players.fullName}) = lower(${name}) and ${players.position} = ${position}`);
  const espn = same.filter((p) => p.id > MANUAL_PLAYER_BASE);
  if (espn.length === 1) return espn[0]!.id;
  const manual = same.find((p) => p.id <= MANUAL_PLAYER_BASE);
  if (manual) return manual.id;
  const [low] = await db.select({ min: sql<number | null>`min(${players.id})` }).from(players);
  const id = Math.min(MANUAL_PLAYER_BASE, Number(low?.min ?? 0)) - 1;
  await db.insert(players).values({ id, fullName: name, position });
  return id;
}

export async function storeFills(db: Db, sides: SideFill[], actor = "lineup-fill loader"): Promise<SideOutcome[]> {
  const out: SideOutcome[] = [];
  for (const side of sides) {
    const base = { season: side.season, week: side.week, clubId: side.clubId, lines: side.lines.map((l) => l.line) };
    const reject = (reason: string) => out.push({ ...base, result: "rejected", reason });

    const [season] = await db.select({ verifiedAt: seasons.verifiedAt }).from(seasons).where(eq(seasons.year, side.season));
    if (!season?.verifiedAt) {
      reject(`season ${side.season} is not imported and verified`);
      continue;
    }
    const [game] = await db
      .select()
      .from(matchups)
      .where(and(eq(matchups.season, side.season), eq(matchups.matchupPeriod, side.week), sql`(${matchups.homeClubId} = ${side.clubId} or ${matchups.awayClubId} = ${side.clubId})`));
    if (!game || game.awayClubId === null) {
      reject(`club ${side.clubId} has no game in week ${side.week}`);
      continue;
    }
    const isHome = game.homeClubId === side.clubId;
    const complete = isHome ? game.homeLineupComplete : game.awayLineupComplete;
    const score = isHome ? game.homePointsCenti : game.awayPointsCenti;
    const espnLines = await db
      .select({ playerId: lineupEntries.playerId, pts: lineupEntries.pointsCenti, name: players.fullName })
      .from(lineupEntries)
      .innerJoin(players, eq(players.id, lineupEntries.playerId))
      .where(and(eq(lineupEntries.season, side.season), eq(lineupEntries.scoringPeriod, side.week), eq(lineupEntries.clubId, side.clubId), eq(lineupEntries.started, true), eq(lineupEntries.manual, false)));
    const espnSum = espnLines.reduce((a, l) => a + l.pts, 0);
    const named = side.lines.filter((l) => l.playerName);

    if (!named.length) {
      if (complete === true && espnSum === score) {
        reject("this lineup is already complete");
        continue;
      }
      await db.transaction(async (tx) => {
        await tx.delete(manualLineupFills).where(and(eq(manualLineupFills.season, side.season), eq(manualLineupFills.scoringPeriod, side.week), eq(manualLineupFills.clubId, side.clubId)));
        await tx.insert(manualLineupFills).values({ season: side.season, scoringPeriod: side.week, clubId: side.clubId, note: side.lines[0]?.note ?? "not on ESPN" });
        await tx.insert(auditLog).values({ actor, action: "manual-lineup-not-on-espn", target: `${side.season}:${side.week}:${side.clubId}` });
      });
      out.push({ ...base, result: "not-on-espn" });
      continue;
    }
    const check = checkSide(score, espnSum, named.map((l) => ({ playerName: l.playerName!, pointsCenti: l.pointsCenti! })));
    if (!check.ok) {
      reject(check.reason);
      continue;
    }
    const clash = named.find((l) => espnLines.some((e) => e.name.toLowerCase() === l.playerName!.toLowerCase()));
    if (clash) {
      reject(`${clash.playerName} is already in ESPN's lineup for this week`);
      continue;
    }
    const ids: number[] = [];
    for (const l of named) ids.push(await playerIdFor(db, l.playerName!, l.position!));
    if (new Set(ids).size !== ids.length || ids.some((id) => espnLines.some((e) => e.playerId === id))) {
      reject("two lines are the same player, or a player is already in ESPN's lineup");
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.delete(manualLineupFills).where(and(eq(manualLineupFills.season, side.season), eq(manualLineupFills.scoringPeriod, side.week), eq(manualLineupFills.clubId, side.clubId)));
      await tx.insert(manualLineupFills).values(
        named.map((l, i) => ({ season: side.season, scoringPeriod: side.week, clubId: side.clubId, playerId: ids[i]!, playerName: l.playerName, position: l.position, pointsCenti: l.pointsCenti, note: l.note })),
      );
      await tx.insert(auditLog).values({
        actor,
        action: "manual-lineup-fill",
        target: `${side.season}:${side.week}:${side.clubId}`,
        detail: { players: named.map((l, i) => ({ name: l.playerName, position: l.position, pointsCenti: l.pointsCenti, playerId: ids[i] })) },
      });
    });
    out.push({ ...base, result: "accepted" });
  }
  return out;
}
