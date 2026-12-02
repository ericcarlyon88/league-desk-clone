/**
 * Who holds what: every grant that hasn't been revoked, with its award, for the public pages.
 * Hardware Score = the points of everything an owner holds (each milestone step is its own grant with its own points).
 * Ties break by more Champs Cups, then more Runner-up finishes, then fewer Sackos; still level = shared rank.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awardGrants, siteSettings } from "@/db/schema";
import { listAwards, type AwardRow } from "./index";

export type Grant = typeof awardGrants.$inferSelect;
export type Holding = Grant & { award: AwardRow; points: number };

export function grantPoints(award: AwardRow, step: string | null): number {
  if (step && award.steps?.length) return award.steps.find((s) => s.step === step)?.points ?? 0;
  return award.points;
}

export async function loadHoldings(db: Db): Promise<{ awards: AwardRow[]; holdings: Holding[] }> {
  const list = await listAwards(db);
  const by = new Map(list.map((a) => [a.id, a]));
  // Seasons that failed the ESPN cross-check keep their grants in the database but are hidden until fixed.
  const [flag] = await db.select().from(siteSettings).where(eq(siteSettings.key, "hardware_flagged_seasons"));
  const hidden = new Set(((flag?.value as { season: number }[] | undefined) ?? []).map((f) => f.season));
  const rows = await db.select().from(awardGrants).where(and(isNull(awardGrants.revokedAt))).orderBy(desc(awardGrants.season), desc(awardGrants.week), desc(awardGrants.id));
  return {
    awards: list,
    holdings: rows.filter((g) => by.has(g.awardId) && !hidden.has(g.season)).map((g) => ({ ...g, award: by.get(g.awardId)!, points: grantPoints(by.get(g.awardId)!, g.step) })),
  };
}

export type RankingRow = { ownerId: number; score: number; count: number; cups: number; runnerUps: number; sackos: number; rank: number };

/**
 * Player Rankings from real grants. `season` limits to that season's grants (This Season); omit for All-Time.
 * `by` "count" ranks by trophies held, for when the league keeps the Hardware Score private.
 */
export function rankings(holdings: Holding[], season?: number, by: "score" | "count" = "score"): RankingRow[] {
  const m = new Map<number, RankingRow>();
  for (const h of holdings) {
    if (h.ownerId == null || (season !== undefined && h.season !== season)) continue;
    const r = m.get(h.ownerId) ?? { ownerId: h.ownerId, score: 0, count: 0, cups: 0, runnerUps: 0, sackos: 0, rank: 0 };
    r.score += h.points;
    r.count++;
    if (h.awardId === "the-champs-cup") r.cups++;
    if (h.awardId === "runner-up") r.runnerUps++;
    if (h.awardId === "the-sacko") r.sackos++;
    m.set(h.ownerId, r);
  }
  const cmp = (a: RankingRow, b: RankingRow) => (by === "score" ? b.score - a.score : b.count - a.count) || b.cups - a.cups || b.runnerUps - a.runnerUps || a.sackos - b.sackos;
  const out = [...m.values()].sort((a, b) => cmp(a, b) || a.ownerId - b.ownerId);
  out.forEach((r, i) => (r.rank = i > 0 && cmp(out[i - 1]!, r) === 0 ? out[i - 1]!.rank : i + 1));
  return out;
}

