/**
 * One person, several ESPN accounts. The league file lists them (leagues/<slug>.json ownerMerges), by ESPN member id
 * so it means the same thing on every database. The importer files every `from` member's teams under the `into`
 * member, and `applyOwnerMerges` does the same for data already imported (it runs at every server start; a second
 * run changes nothing).
 */
import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awardGrants, owners, seasonTeams } from "@/db/schema";
import { audit } from "@/lib/auth/accounts";
import type { LeagueConfig } from "@/config/league";

export type OwnerMerge = LeagueConfig["ownerMerges"][number];

/** The member id a team should be filed under. */
export function canonicalMember(member: string, merges: OwnerMerge[]): string {
  const up = member.toUpperCase();
  return merges.find((m) => m.from.some((f) => f.toUpperCase() === up))?.into ?? member;
}

type Tx = Pick<Db, "select" | "insert" | "update">;

/** The owner row for a member id, created if it doesn't exist yet (e.g. a merge target not imported yet). */
export async function ownerIdFor(tx: Tx, member: string, fallbackName: string): Promise<number> {
  const [row] = await tx.select({ id: owners.id }).from(owners).where(eq(owners.espnMemberId, member));
  if (row) return row.id;
  const [made] = await tx.insert(owners).values({ espnMemberId: member, displayName: fallbackName }).onConflictDoNothing().returning({ id: owners.id });
  if (made) return made.id;
  const [again] = await tx.select({ id: owners.id }).from(owners).where(eq(owners.espnMemberId, member));
  return again!.id;
}

/** Sets the league file's display names (ownerNames). Idempotent; audited when a name actually changes. */
export async function applyOwnerNames(db: Pick<Db, "select" | "update" | "insert">, names: Record<string, string>, actor = "league file"): Promise<number> {
  let changed = 0;
  for (const [member, name] of Object.entries(names)) {
    const [row] = await db.select().from(owners).where(eq(owners.espnMemberId, member));
    if (!row || row.displayName === name) continue;
    await db.update(owners).set({ displayName: name }).where(eq(owners.id, row.id));
    await audit(db as Db, actor, "owner-renamed", String(row.id), { from: row.displayName, to: name });
    changed++;
  }
  return changed;
}

export type MergeResult = { into: string; moved: { teams: number; grants: number }; from: number[] };

/** Applies every merge to data already in the database. Idempotent; audited only when something changed. */
export async function applyOwnerMerges(db: Db, merges: OwnerMerge[], actor = "league file"): Promise<MergeResult[]> {
  const out: MergeResult[] = [];
  for (const m of merges) {
    const fromRows = await db.select().from(owners).where(inArray(owners.espnMemberId, m.from));
    if (!fromRows.length) continue;
    const intoId = await ownerIdFor(db, m.into, m.name ?? fromRows[0]!.displayName);
    if (m.name) await db.update(owners).set({ displayName: m.name }).where(eq(owners.id, intoId));
    const fromIds = fromRows.map((r) => r.id).filter((id) => id !== intoId);
    if (!fromIds.length) continue;
    const teams = await db.update(seasonTeams).set({ ownerId: intoId }).where(inArray(seasonTeams.ownerId, fromIds)).returning({ s: seasonTeams.season });
    const grants = await db.update(awardGrants).set({ ownerId: intoId }).where(inArray(awardGrants.ownerId, fromIds)).returning({ id: awardGrants.id });
    await db.update(awardGrants).set({ rivalOwnerId: intoId }).where(inArray(awardGrants.rivalOwnerId, fromIds));
    await db.update(owners).set({ active: false }).where(inArray(owners.id, fromIds));
    const r = { into: m.into, moved: { teams: teams.length, grants: grants.length }, from: fromIds };
    if (teams.length || grants.length) await audit(db, actor, "owners-merged", String(intoId), r);
    out.push(r);
  }
  return out;
}
