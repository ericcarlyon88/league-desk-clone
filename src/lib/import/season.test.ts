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

describe("importSeason: stat corrections ESPN made after a game", () => {
  // The league's rules for a blocked-kick return touchdown (stat 93, 6 points) and a sack (stat 99, 1 point for a D/ST).
  const scoring = { scoringItems: [{ statId: 93, points: 6, pointsOverrides: { "16": 6 }, isReverseItem: false }, { statId: 99, points: 0, pointsOverrides: { "16": 1 }, isReverseItem: false }] };
  // Week 2, club 1 (home in game 3) scored 44.44 + 0. After the game ESPN takes 6 points off the first starter, as it
  // did with a touchdown in 2021; the game score stays 44.44. `touchdowns` is the team's tally on game day.
  const corrected = (touchdowns: number) =>
    source({
      season: (s) => Object.assign(s.settings, { scoringSettings: scoring }),
      period: (p, j) => {
        if (p !== 2) return;
        const home = j.schedule[0]!.home;
        home.rosterForCurrentScoringPeriod.entries[0]!.playerPoolEntry.player.stats[0]!.appliedTotal = 38.44;
        Object.assign(home, { cumulativeScore: { scoreByStat: { "93": { score: touchdowns }, "99": { score: 0 } } } });
      },
    });

  it("accepts and stores a gap ESPN's game-day stat tally explains exactly", async () => {
    const r = await importSeason(db, corrected(1), 2025);
    expect(r.problems).toEqual([]);
    expect(r.verified).toBe(true);
    expect(r.statCorrections).toEqual([{ matchupPeriod: 2, clubId: 1, correctionCenti: 600, changes: [{ statId: 93, change: 1, pointsEach: 6 }] }]);
    const games = await db.select().from(matchups).where(eq(matchups.season, 2025));
    const g = games.find((x) => x.matchupPeriod === 2 && x.homeClubId === 1)!;
    // The game score stays ESPN's; the side is complete because starters (38.44) + correction (6.00) = 44.44.
    expect(g.homePointsCenti).toBe(4444);
    expect(g.homeStatCorrectionCenti).toBe(600);
    expect(g.homeLineupComplete).toBe(true);
    expect(g.awayStatCorrectionCenti).toBeNull();
    expect(games.filter((x) => x !== g).every((x) => x.homeStatCorrectionCenti === null && x.awayStatCorrectionCenti === null)).toBe(true);
    // Player points are ESPN's current ones.
    const lines = await db.select().from(lineupEntries).where(eq(lineupEntries.scoringPeriod, 2));
    expect(lines.some((l) => l.clubId === 1 && l.started && l.pointsCenti === 3844)).toBe(true);
  });

  it("still refuses a gap the tally doesn't explain", async () => {
    const r = await importSeason(db, corrected(0), 2025);
    expect(r.verified).toBe(false);
    expect(r.statCorrections).toEqual([]);
    const p = r.problems.find((x) => x.code === "lineup-sum");
    expect(p?.message).toBe("Club 1, period 2: starters add up to 38.44, ESPN score is 44.44 (not an ESPN stat correction: ESPN's stat tally for the week matches the starters)");
  });

  it("stores no correction for a season where everything adds up", async () => {
    const r = await importSeason(db, source({ season: (s) => Object.assign(s.settings, { scoringSettings: scoring }) }), 2025);
    expect(r.verified).toBe(true);
    expect(r.statCorrections).toEqual([]);
    const games = await db.select().from(matchups);
    expect(games.every((x) => x.homeStatCorrectionCenti === null && x.awayStatCorrectionCenti === null)).toBe(true);
  });
});
