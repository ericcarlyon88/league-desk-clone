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

  it("accepts ESPN's tiebreak on level scores and flags the game", async () => {
    const r = await importSeason(db, source({
      season: (s) => {
        // Make week 1's 3 v 4 game level at 20.00 each; ESPN gives it to the home side.
        const g = s.schedule[1]!;
        g.away.totalPoints = 20; g.winner = "HOME";
        // Club 3 was 0-1-1 (lost week 1, tied week 2); club 4 was 2-0. Week 1 now goes to club 3 on the tiebreak.
        s.teams[2]!.record.overall = { wins: 1, losses: 0, ties: 1, pointsFor: 64.44, pointsAgainst: 64.44 };
        s.teams[3]!.record.overall = { wins: 1, losses: 1, ties: 0, pointsFor: 88, pointsAgainst: 86.6 };
      },
      period: (p, j) => {
        if (p === 1) j.schedule[1]!.away.rosterForCurrentScoringPeriod.entries[0]!.playerPoolEntry.player.stats[0]!.appliedTotal = 11.34;
      },
    }), 2025);
    expect(r.problems).toEqual([]);
    const tied = (await db.select().from(matchups)).filter((m) => m.decidedByTiebreak);
    expect(tied).toHaveLength(1);
    expect(tied[0]?.winner).toBe("home");
  });

  it("reads pre-2018 seasons from rosterForMatchupPeriod (starters only)", async () => {
    const r = await importSeason(db, source({
      period: (_p, j) => {
        for (const g of j.schedule) for (const side of [g.home, g.away] as Record<string, unknown>[]) {
          const roster = side.rosterForCurrentScoringPeriod as { entries: { lineupSlotId: number }[] };
          side.rosterForMatchupPeriod = { entries: roster.entries.filter((e) => e.lineupSlotId !== 20) };
          delete side.rosterForCurrentScoringPeriod;
        }
      },
    }), 2025);
    expect(r.problems).toEqual([]);
    expect(r.lineupCoverage).toBe("starters");
    expect(r.counts.lineups).toBeGreaterThan(0);
  });

  it("verifies scores only, and says so, when ESPN has no player data for the season", async () => {
    const r = await importSeason(db, source({ period: (_p, j) => { j.schedule = []; } }), 2025);
    expect(r.verified).toBe(true);
    expect(r.lineupCoverage).toBe("none");
    const [s] = await db.select().from(seasons);
    expect(s?.lineupCoverage).toBe("none");
  });

  it("still fails when only some weeks are missing player data", async () => {
    const r = await importSeason(db, source({ period: (p, j) => { if (p === 2) j.schedule = []; } }), 2025);
    expect(r.verified).toBe(false);
    expect(r.problems.map((p) => p.code)).toContain("lineup-missing");
  });

  it("counts an empty roster (abandoned team) that scored 0 as checked", async () => {
    const r = await importSeason(db, source({
      season: (s) => {
        const g = s.schedule[5]!; // consolation game, 2 v 3
        g.home.totalPoints = 0; g.away.totalPoints = 0; g.winner = "HOME";
      },
      period: (p, j) => {
        if (p !== 3) return;
        for (const side of [j.schedule[1]!.home, j.schedule[1]!.away]) side.rosterForCurrentScoringPeriod.entries = [];
      },
    }), 2025);
    expect(r.problems).toEqual([]);
  });

  it("treats a season as complete when the final week also has a bye", async () => {
    const r = await importSeason(db, source({
      season: (s) => {
        s.schedule.push({ id: 99, matchupPeriodId: 3, playoffTierType: "NONE", winner: "UNDECIDED", home: { teamId: 4, totalPoints: 0 } } as never);
      },
    }), 2025);
    expect(r.status).toBe("complete");
  });

  it("pre-2018: a side missing a player is marked incomplete, not passed off as complete", async () => {
    const toHistorical = (_p: number, j: ReturnType<typeof fakePeriod>) => {
      for (const g of j.schedule) for (const side of [g.home, g.away] as Record<string, unknown>[]) {
        const roster = side.rosterForCurrentScoringPeriod as { entries: { lineupSlotId: number }[] };
        side.rosterForMatchupPeriod = { entries: roster.entries.filter((e) => e.lineupSlotId !== 20) };
        delete side.rosterForCurrentScoringPeriod;
      }
    };
    const r = await importSeason(db, source({
      period: (p, j) => {
        toHistorical(p, j);
        // ESPN's history lost one of club 1's week-1 starters.
        if (p === 1) (j.schedule[0]!.home as unknown as { rosterForMatchupPeriod: { entries: unknown[] } }).rosterForMatchupPeriod.entries.pop();
      },
    }), 2025);
    expect(r.verified).toBe(true);
    expect(r.lineupCoverage).toBe("partial");
    expect(r.notes).toHaveLength(1);
    const rows = await db.select().from(matchups);
    const week1 = rows.find((m) => m.matchupPeriod === 1 && m.homeClubId === 1)!;
    expect(week1.homeLineupComplete).toBe(false);
    expect(week1.awayLineupComplete).toBe(true);
    // Slots are unknown in this data, so none are guessed.
    expect(new Set((await db.select().from(lineupEntries)).map((l) => l.slot))).toEqual(new Set(["STARTER"]));
  });

  it("2018 on: the same gap fails the season", async () => {
    const r = await importSeason(db, source({
      period: (p, j) => { if (p === 1) j.schedule[0]!.home.rosterForCurrentScoringPeriod.entries.shift(); },
    }), 2025);
    expect(r.verified).toBe(false);
  });
});

describe("refresh (keepVerified)", () => {
  it("keeps the last verified copy when new ESPN data fails a check", async () => {
    await importSeason(db, source(), 2025);
    const bad = source({ period: (p, j) => { if (p === 1) j.schedule[0]!.home.rosterForCurrentScoringPeriod.entries.shift(); } });
    const r = await importSeason(db, bad, 2025, { keepVerified: true });
    expect(r.verified).toBe(false);
    expect(r.kept).toBeInstanceOf(Date);
    const [s] = await db.select().from(seasons).where(eq(seasons.year, 2025));
    expect(s?.verifiedAt).toBeInstanceOf(Date);
    // Without the option the failure is written and the season is hidden until fixed.
    await importSeason(db, bad, 2025);
    expect((await db.select().from(seasons).where(eq(seasons.year, 2025)))[0]?.verifiedAt).toBeNull();
  });
});
