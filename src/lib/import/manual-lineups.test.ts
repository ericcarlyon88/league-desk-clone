import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { openDb, type Db } from "@/db/client";
import { auditLog, lineupEntries, manualLineupFills, matchups, players } from "@/db/schema";
import { importSeason, type SeasonSource } from "./season";
import { fakePeriod, fakeSeason } from "./fixture.test-helper";
import { checkSide, parseCsv, parseFillSheet, parsePoints } from "./manual-lineups";
import { MANUAL_PLAYER_BASE, storeFills } from "./load-fills";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

/** Pre-2018 shape; ESPN's history lost club 1's second week-1 starter (40.50 points). */
const historical: SeasonSource = {
  season: async (y) => ({ json: fakeSeason(y) }),
  period: async (_y, p) => {
    const j = fakePeriod(p);
    for (const g of j.schedule) for (const side of [g.home, g.away] as Record<string, unknown>[]) {
      const roster = side.rosterForCurrentScoringPeriod as { entries: { lineupSlotId: number }[] };
      side.rosterForMatchupPeriod = { entries: roster.entries.filter((e) => e.lineupSlotId !== 20) };
      delete side.rosterForCurrentScoringPeriod;
    }
    if (p === 1) (j.schedule[0]!.home as unknown as { rosterForMatchupPeriod: { entries: unknown[] } }).rosterForMatchupPeriod.entries.pop();
    return { json: j };
  },
};
const HEADER = "season,week,club_id,team,missing_points,player_name,position,points,notes";
const sheet = (...lines: string[]) => [HEADER, ...lines].join("\n") + "\n";
const club1Week1 = async () => (await db.select().from(matchups).where(and(eq(matchups.season, 2015), eq(matchups.matchupPeriod, 1), eq(matchups.homeClubId, 1))))[0]!;

describe("fill sheet parsing", () => {
  it("reads quoted fields, skips untouched template lines, and groups lines by team-week", () => {
    expect(parseCsv('a,"b, ""c""",d\r\n1,2,3\n')).toEqual([["a", 'b, "c"', "d"], ["1", "2", "3"]]);
    const { sides, errors } = parseFillSheet(sheet(
      '2015,1,1,"Team, One",40.50,Some Receiver,WR,40.5,',
      "2015,1,1,,,Second Guy,dst,0,",
      "2015,2,3,Three,10.00,,RB,,",
      "2015,2,4,Four,5.00,,,,not on ESPN",
    ));
    expect(errors).toEqual([]);
    expect(sides).toHaveLength(2);
    expect(sides[0]!.lines.map((l) => [l.playerName, l.position, l.pointsCenti])).toEqual([["Some Receiver", "WR", 4050], ["Second Guy", "D/ST", 0]]);
    expect(sides[1]!.lines[0]!.notOnEspn).toBe(true);
  });

  it("refuses bad positions and points instead of guessing", () => {
    expect(parsePoints("7.125")).toBeNull();
    expect(parsePoints("-3")).toBe(-300);
    const { sides, errors } = parseFillSheet(sheet("2015,1,1,One,40.50,X,LB,40.5,", "2015,1,2,Two,1,Y,WR,abc,"));
    expect(sides).toEqual([]);
    expect(errors).toHaveLength(2);
  });

  it("checks that the players close the gap exactly", () => {
    expect(checkSide(9075, 5025, [{ playerName: "A", pointsCenti: 4050 }])).toEqual({ ok: true });
    expect(checkSide(9075, 5025, [{ playerName: "A", pointsCenti: 4049 }]).ok).toBe(false);
    expect(checkSide(9075, 9075, [{ playerName: "A", pointsCenti: 0 }]).ok).toBe(false);
    expect(checkSide(100, 300, [{ playerName: "D", pointsCenti: -200 }])).toEqual({ ok: true });
  });
});

describe("loading fills", () => {
  it("accepts a fill that adds up, and every later import applies it and completes the lineup", async () => {
    await importSeason(db, historical, 2015);
    expect((await club1Week1()).homeLineupComplete).toBe(false);

    const { sides } = parseFillSheet(sheet("2015,1,1,One,40.50,Lost Receiver,WR,40.50,from ESPN box score"));
    const out = await storeFills(db, sides);
    expect(out.map((o) => o.result)).toEqual(["accepted"]);
    const [fill] = await db.select().from(manualLineupFills);
    expect(fill!.playerId).toBeLessThan(MANUAL_PLAYER_BASE);
    expect((await db.select().from(auditLog)).map((a) => a.action)).toEqual(["manual-lineup-fill"]);

    const r = await importSeason(db, historical, 2015);
    expect(r.verified).toBe(true);
    expect(r.counts.manualLineups).toBe(1);
    expect(r.notes).toEqual([]);
    expect(r.lineupCoverage).toBe("starters");
    expect((await club1Week1()).homeLineupComplete).toBe(true);
    const manual = await db.select().from(lineupEntries).where(eq(lineupEntries.manual, true));
    expect(manual.map((l) => [l.clubId, l.scoringPeriod, l.pointsCenti])).toEqual([[1, 1, 4050]]);

    // Loading the same sheet again replaces the fill rather than doubling it, and reuses the player.
    await storeFills(db, sides);
    expect(await db.select().from(manualLineupFills)).toHaveLength(1);
    expect((await db.select().from(players)).filter((p) => p.id <= MANUAL_PLAYER_BASE)).toHaveLength(1);
  });

  it("rejects a fill that is off by a hundredth and saves nothing", async () => {
    await importSeason(db, historical, 2015);
    const out = await storeFills(db, parseFillSheet(sheet("2015,1,1,One,40.50,Lost Receiver,WR,40.49,")).sides);
    expect(out[0]!.result).toBe("rejected");
    expect(out[0]!.reason).toMatch(/40\.49.*40\.50/);
    expect(await db.select().from(manualLineupFills)).toEqual([]);
    expect((await club1Week1()).homeLineupComplete).toBe(false);
  });

  it("rejects fills for a side that is already complete, and records 'not on ESPN' without changing anything", async () => {
    await importSeason(db, historical, 2015);
    const out = await storeFills(db, parseFillSheet(sheet("2015,1,2,Two,0,Someone,WR,1,", "2015,1,1,One,40.50,,,,not on ESPN")).sides);
    expect(out.map((o) => o.result)).toEqual(["rejected", "not-on-espn"]);
    const r = await importSeason(db, historical, 2015);
    expect(r.counts.manualLineups).toBe(0);
    expect((await club1Week1()).homeLineupComplete).toBe(false);
  });

  it("an import drops a stored fill that no longer adds up, and says so", async () => {
    await importSeason(db, historical, 2015);
    await storeFills(db, parseFillSheet(sheet("2015,1,1,One,40.50,Lost Receiver,WR,40.50,")).sides);
    await db.update(manualLineupFills).set({ pointsCenti: 4000 });
    const r = await importSeason(db, historical, 2015);
    expect(r.counts.manualLineups).toBe(0);
    expect(r.notes.map((n) => n.code).sort()).toEqual(["lineup-sum", "manual-fill-rejected"]);
    expect((await club1Week1()).homeLineupComplete).toBe(false);
  });
});
