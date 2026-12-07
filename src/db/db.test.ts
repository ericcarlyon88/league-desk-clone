import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "./client";
import { seedDefaults } from "./seed-defaults";
import { league } from "@/config/league";
import { articleSchedules, clubs, matchups, seasons } from "./schema";

describe("database", () => {
  it("migrates an empty PGlite database and round-trips league rows", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seedDefaults(db);
      await seedDefaults(db); // idempotent
      const schedules = await db.select().from(articleSchedules);
      expect(schedules).toHaveLength(league().schedules.length);

      await db.insert(seasons).values({ year: 2025, status: "complete", regularSeasonWeeks: 14 });
      await db.insert(clubs).values([{ id: 1 }, { id: 2 }]);
      await db.insert(matchups).values({
        season: 2025, matchupPeriod: 1, espnMatchupId: 1, homeClubId: 1, awayClubId: 2,
        homePointsCenti: 14575, awayPointsCenti: 12500, winner: "home",
      });
      const rows = await db.select().from(matchups).where(eq(matchups.season, 2025));
      expect(rows[0]?.homePointsCenti).toBe(14575);
    } finally {
      await close();
    }
  });
});

describe("openDb on disk", () => {
  it("creates missing parent folders for the PGlite directory", async () => {
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const root = await mkdtemp(path.join(tmpdir(), "ld-"));
    const { close } = await openDb({ url: "", dir: path.join(root, "data", "pg") });
    await close();
    await rm(root, { recursive: true, force: true });
  });
});
