/**
 * One-time changes to awards that were already seeded (seeding never overwrites an existing award row, so admin
 * changes survive). Each correction runs once per database, is recorded in site_settings, and is audited.
 *
 * original-founder (Eric, Nov 30, 2026): "Original" moves to the new Founder tier above Dynasty, worth no points,
 * to celebrate original members who are still playing. Grants made under the old rule to owners who no longer play
 * are revoked once, with the reason recorded. From then on earned trophies are permanent again: a founder who
 * leaves later keeps theirs.
 */
import { and, desc, eq, isNotNull, isNull, notInArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { awardGrants, awards, seasons, seasonTeams, siteSettings } from "@/db/schema";
import { audit } from "@/lib/auth/accounts";
import spec from "../../../hardware-design/awards-spec.json";

const KEY = "hardware_correction_original_founder";

export async function applyAwardCorrections(db: Db): Promise<void> {
  const [done] = await db.select().from(siteSettings).where(eq(siteSettings.key, KEY));
  if (done) return;
  const [row] = await db.select().from(awards).where(eq(awards.id, "original"));
  if (!row) return;
  const s = (spec as { awards: { id: string; desc: string }[] }).awards.find((a) => a.id === "original")!;
  await db.update(awards).set({ tier: "founder", points: 0, steps: null, description: s.desc, sortOrder: -1 }).where(eq(awards.id, "original"));

  // Owners in the newest verified season are the ones still playing.
  const [latest] = await db.select({ year: seasons.year }).from(seasons).where(isNotNull(seasons.verifiedAt)).orderBy(desc(seasons.year)).limit(1);
  let revoked = 0;
  if (latest) {
    const playing = (await db.select({ o: seasonTeams.ownerId }).from(seasonTeams).where(eq(seasonTeams.season, latest.year))).map((r) => r.o).filter((o): o is number => o != null);
    if (playing.length) {
      const gone = await db
        .update(awardGrants)
        .set({ revokedAt: new Date(), revokedReason: `Original redefined (Eric, Nov 30, 2026): only original members still playing in ${latest.year}` })
        .where(and(eq(awardGrants.awardId, "original"), isNull(awardGrants.revokedAt), notInArray(awardGrants.ownerId, playing)))
        .returning({ id: awardGrants.id });
      revoked = gone.length;
    }
  }
  await audit(db, "award correction", "award-redefined", "original", { tier: { from: row.tier, to: "founder" }, points: { from: row.points, to: 0 }, revoked });
  await db.insert(siteSettings).values({ key: KEY, value: { at: new Date().toISOString(), revoked }, updatedBy: "award correction" }).onConflictDoNothing();
}

