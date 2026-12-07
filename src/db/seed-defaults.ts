/** Rows every install starts with. Safe to run on every start: existing rows are left alone. */
import { league } from "@/config/league";
import { relabelAward } from "@/lib/hardware/league-names";
import { and, eq } from "drizzle-orm";
import type { Db } from "./client";
import spec from "../../hardware-design/awards-spec.json";
import { articleSchedules, awards, siteSettings } from "./schema";

/** Publishing slots come from the league's config file; admins change them later in the database. */
export async function seedDefaults(db: Db): Promise<void> {
  const slots = league().schedules;
  if (slots.length) {
    await db
      .insert(articleSchedules)
      .values(slots.map((s) => ({ ...s, autoPublish: true, enabled: true })))
      .onConflictDoNothing();
  }
  await applyScheduleChanges(db);
  await seedAwards(db);
  // People with more than one ESPN account (leagues/<slug>.json ownerMerges). Idempotent; audited when it moves rows.
  const { applyOwnerMerges, applyOwnerNames } = await import("@/lib/import/owner-merges");
  await applyOwnerMerges(db, league().ownerMerges);
  await applyOwnerNames(db, league().ownerNames);
  // ESPN extras (draft-day rank, activity counters, autodraft) for seasons imported before they were kept.
  const { backfillEspnExtras } = await import("@/lib/import/backfill-extras");
  await backfillEspnExtras(db);
  // One-time award changes (e.g. Original → Founder tier), after merges so "still playing" sees merged owners.
  const { applyAwardCorrections } = await import("@/lib/hardware/corrections");
  await applyAwardCorrections(db);
  // Chrome cards by default; points hidden from guests until an admin shows them.
  await db
    .insert(siteSettings)
    .values([
      { key: "hardware_style", value: "cards" },
      { key: "hardware_show_points", value: false },
    ])
    .onConflictDoNothing();
}

type SpecAward = {
  id: string;
  name: string;
  tier: (typeof awards.$inferInsert)["tier"];
  pts: number;
  cadence: string;
  desc: string;
  steps?: { label: string; pts: number }[];
};
const STEPS = ["bronze", "silver", "gold"] as const;

/**
 * The approved award list (hardware-design/awards-spec.json). New awards are added; existing rows are left alone, so
 * points an admin tuned and an award's enabled/disabled/archived status survive restarts.
 */
async function seedAwards(db: Db) {
  const tiers = (spec as { tiers: Record<string, { rank: number }> }).tiers;
  const rank = (t: string) => tiers[t]?.rank ?? 99;
  // Catalog order: tier rank, then points high to low, then name.
  const list = [...(spec as { awards: SpecAward[] }).awards].sort(
    (a, b) => rank(a.tier) - rank(b.tier) || b.pts - a.pts || a.name.localeCompare(b.name),
  );
  await db
    .insert(awards)
    .values(
      list.map((a, i) => ({
        id: a.id,
        // The league's own division and trophy names (East, West and The Champs Cup unless the league says otherwise).
        name: relabelAward(a.name),
        tier: a.tier,
        description: relabelAward(a.desc),
        points: a.pts,
        steps: a.steps?.map((s, j) => ({ step: STEPS[j] ?? "gold", label: s.label, points: s.pts })) ?? null,
        cadence: a.cadence,
        artKey: a.id,
        sortOrder: i,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Schedule changes for rows seeded before them (the seed never overwrites a row).
 *  - Dec 2026: the Week Preview moves from Friday noon (after Thursday's game) to Thursday 9 a.m. Only a row still on
 *    the old default moves, so an admin's own time is kept.
 *  - Dec 2026: the Waiver Wire stays off: it's built on ESPN's live data, which the fact check can't verify.
 */
export async function applyScheduleChanges(db: Db): Promise<void> {
  await db
    .update(articleSchedules)
    .set({ draftDay: 4, draftTime: "06:00", publishDay: 4, publishTime: "09:00" })
    .where(and(eq(articleSchedules.type, "preview"), eq(articleSchedules.publishDay, 5), eq(articleSchedules.publishTime, "12:00")));
  await db.update(articleSchedules).set({ enabled: false }).where(eq(articleSchedules.type, "waiver-wire"));
}
