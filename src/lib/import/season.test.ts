import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/db/client";
import { lineupEntries, matchups, owners, seasons, seasonTeams } from "@/db/schema";
import { importSeason, type SeasonSource } from "./season";
import { fakePeriod, fakeSeason } from "./fixture.test-helper";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

const source = (mutate?: { season?: (s: ReturnType<typeof fakeSeason>) => void; period?: (p: number, j: ReturnType<typeof fakePeriod>) => void }): SeasonSource => ({
  season: async (y) => {
    const s = fakeSeason(y);
    mutate?.season?.(s);
    return { json: s };
  },
  period: async (_y, p) => {
    const j = fakePeriod(p);
    mutate?.period?.(p, j);
    return { json: j };
  },
});

describe("importSeason", () => {
  it("imports a consistent season and marks it verified and complete", async () => {
    const r = await importSeason(db, source(), 2025);
    expect(r.problems).toEqual([]);
    expect(r.verified).toBe(true);
    expect(r.status).toBe("complete");
    const [s] = await db.select().from(seasons).where(eq(seasons.year, 2025));
    expect(s?.verifiedAt).toBeInstanceOf(Date);
    expect(s?.championClubId).toBe(1);
    const teams = await db.select().from(seasonTeams);
    expect(teams.find((t) => t.clubId === 1)?.espnPointsForCenti).toBe(9075 + 4444);
    expect((await db.select().from(owners)).length).toBe(4);
    // Bench rows are kept (for lineup efficiency) and negative scores are not dropped.
    const rows = await db.select().from(lineupEntries);
    expect(rows.some((l) => !l.started)).toBe(true);
    expect(rows.some((l) => l.pointsCenti === -200)).toBe(true);
  });

  it("re-importing replaces rows instead of duplicating them", async () => {
    await importSeason(db, source(), 2025);
    await importSeason(db, source(), 2025);
    expect((await db.select().from(matchups)).length).toBe(6);
  });

  it("refuses to verify when a starter's points don't add up to the game score", async () => {
    const r = await importSeason(db, source({ period: (p, j) => {
      if (p !== 2) return;
      const e = j.schedule[0]!.home.rosterForCurrentScoringPeriod.entries[0]!;
      e.playerPoolEntry.player.stats[0]!.appliedTotal += 0.01;
    } }), 2025);
    expect(r.verified).toBe(false);
    expect(r.problems.map((p) => p.code)).toContain("lineup-sum");
    const [s] = await db.select().from(seasons);
    expect(s?.verifiedAt).toBeNull();
  });

  it("refuses to verify when ESPN's season total disagrees with the games", async () => {
    const r = await importSeason(db, source({ season: (s) => { s.teams[2]!.record.overall.wins += 1; } }), 2025);
    expect(r.verified).toBe(false);
    expect(r.problems.map((p) => p.code)).toContain("total-mismatch");
  });

  it("rejects a response for the wrong season", async () => {
    await expect(importSeason(db, source({ season: (s) => { s.seasonId = 2024; } }), 2025)).rejects.toThrow(/2024/);
  });
});
