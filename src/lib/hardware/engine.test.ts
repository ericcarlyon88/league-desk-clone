import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { awardGrants, awards, clubs, matchups, owners, seasons, seasonTeams } from "@/db/schema";
import { runAwardRules } from "./engine";
import { loadHoldings } from "./holdings";

/** A finished four-team season: 1 beats everyone, wins the final over 2; 4 finishes last. */
async function seed(db: Awaited<ReturnType<typeof openDb>>["db"], championClubId = 1) {
  await seedDefaults(db);
  await db.insert(owners).values([1, 2, 3, 4].map((i) => ({ id: i, displayName: `Owner ${i}` })));
  await db.insert(clubs).values([1, 2, 3, 4].map((i) => ({ id: i })));
  await db.insert(seasons).values({ year: 2013, status: "complete", teamCount: 4, regularSeasonWeeks: 2, playoffTeams: 2, lastScoredWeek: 3, championClubId, lineupCoverage: "none", verifiedAt: new Date(), verification: { decidedThrough: 3 } });
  await db.insert(seasonTeams).values([1, 2, 3, 4].map((i) => ({ season: 2013, clubId: i, ownerId: i, name: `Team ${i}`, playoffSeed: i, finalRank: i })));
  const g = (id: number, week: number, h: number, a: number, hs: number, as: number, playoff = false) => ({
    season: 2013, matchupPeriod: week, espnMatchupId: id, homeClubId: h, awayClubId: a, homePointsCenti: hs, awayPointsCenti: as,
    winner: (hs > as ? "home" : "away") as "home" | "away", isPlayoff: playoff, playoffTier: playoff ? "WINNERS_BRACKET" : "NONE",
  });
  await db.insert(matchups).values([g(1, 1, 1, 2, 12000, 10000), g(2, 1, 3, 4, 11000, 9000), g(3, 2, 1, 3, 13000, 9500), g(4, 2, 2, 4, 10050, 10000), g(5, 3, 1, 2, 14000, 12000, true)]);
}

describe("award engine", () => {
  it("grants from verified data, shares nothing it shouldn't, and a second run adds nothing", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seed(db);
      const first = await runAwardRules(db, "test");
      expect(first.flagged).toEqual([]);
      expect(first.inserted).toBeGreaterThan(0);
      expect(first.missingRules).toEqual([]);
      const cup = await db.select().from(awardGrants).where(eq(awardGrants.awardId, "the-champs-cup"));
      expect(cup.map((c) => [c.clubId, c.ownerId, c.grantedBy])).toEqual([[1, 1, "rule"]]);
      const second = await runAwardRules(db, "test");
      expect(second.inserted).toBe(0);
      expect(second.locked).toEqual([2013]);
    } finally {
      await close();
    }
  });

  it("gives a paused award nothing new, and keeps trophies already earned", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seed(db);
      await db.update(awards).set({ status: "disabled" }).where(eq(awards.id, "gameball"));
      const r = await runAwardRules(db, "test");
      expect(r.byAward.gameball ?? 0).toBe(0);
      expect(r.skippedPaused).toBeGreaterThan(0);
      expect(r.byAward["the-sacko"]).toBe(1);
    } finally {
      await close();
    }
  });

  it("gives an owner each career milestone once, even when two of their teams earn it", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seed(db);
      // Owner 1 also ran club 2 (one person, two accounts, already merged).
      await db.update(seasonTeams).set({ ownerId: 1 }).where(eq(seasonTeams.clubId, 2));
      await runAwardRules(db, "test");
      const original = await db.select().from(awardGrants).where(eq(awardGrants.awardId, "original"));
      expect(original.filter((g) => g.ownerId === 1)).toHaveLength(1);
      expect((await runAwardRules(db, "test")).inserted).toBe(0);
    } finally {
      await close();
    }
  });

  it("flags a season whose final disagrees with ESPN, grants nothing for it, and hides it", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seed(db, 2); // ESPN says club 2 won, but club 1 won the final.
      const r = await runAwardRules(db, "test");
      expect(r.flagged.map((f) => f.season)).toEqual([2013]);
      expect(r.byAward["the-champs-cup"] ?? 0).toBe(0);
      expect(r.byAward.gameball ?? 0).toBe(0);
      expect((await loadHoldings(db)).holdings.filter((h) => h.season === 2013)).toEqual([]);
    } finally {
      await close();
    }
  });
});
