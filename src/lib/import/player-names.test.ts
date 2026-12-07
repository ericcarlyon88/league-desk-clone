import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/db/client";
import { players } from "@/db/schema";
import { importSeason, type SeasonSource } from "./season";
import { fakePeriod, fakeSeason } from "./fixture.test-helper";
import { defenseFromId, parseAthlete, parsePlayerInfo, resolvePlayerNames, type PlayerLookup } from "./player-names";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

/** Period 1: the first starter of club 1 comes without a name, as in ESPN's pre-2018 history. */
const source: SeasonSource = {
  season: async (y) => ({ json: fakeSeason(y) }),
  period: async (_y, p) => {
    const j = fakePeriod(p);
    if (p === 1) {
      const home = j.schedule.find((g) => g.home.teamId === 1)?.home ?? j.schedule.find((g) => g.away.teamId === 1)!.away;
      delete (home.rosterForCurrentScoringPeriod.entries[0]!.playerPoolEntry.player as { fullName?: string }).fullName;
    }
    return { json: j };
  },
};

describe("player names", () => {
  it("parses ESPN's player pool and skips rows without a real name", () => {
    expect(
      parsePlayerInfo({ players: [{ id: 9588, player: { fullName: "Some Back", defaultPositionId: 2 } }, { id: 1, player: {} }, { id: -16026, player: { fullName: "Seahawks D/ST" } }] }),
    ).toEqual([
      { id: 9588, fullName: "Some Back", position: "RB" },
      { id: -16026, fullName: "Seahawks D/ST", position: "D/ST" },
    ]);
    expect(parsePlayerInfo(null)).toEqual([]);
  });

  it("names a team defense from its id, and nothing else", () => {
    expect(defenseFromId(-16026)).toEqual({ id: -16026, fullName: "Seahawks D/ST", position: "D/ST" });
    expect(defenseFromId(-16031)).toBeNull();
    expect(defenseFromId(9588)).toBeNull();
  });

  it("looks up unnamed players in their season first, then the current one, and a re-import keeps the name", async () => {
    await importSeason(db, source, 2015);
    // The lineup player, and the fixture's draft pick (9001), which no box score names.
    const unnamed = (await db.select().from(players)).filter((p) => /^Player /.test(p.fullName)).map((p) => p.id);
    expect(unnamed).toHaveLength(2);
    expect(unnamed).toContain(9001);
    const id = unnamed.find((i) => i !== 9001)!;

    const asked: number[] = [];
    const lookup: PlayerLookup = async (season, ids) => {
      asked.push(season);
      return season === 2026 ? { players: ids.map((i) => ({ id: i, player: { fullName: "Found Later", defaultPositionId: 2 } })) } : { players: [] };
    };
    const r = await resolvePlayerNames(db, lookup, 2026);
    expect(asked).toEqual([2015, 2026]);
    expect(r.missing).toEqual([]);
    expect((await db.select().from(players).where(eq(players.id, id)))[0]?.fullName).toBe("Found Later");

    await importSeason(db, source, 2015);
    expect((await db.select().from(players).where(eq(players.id, id)))[0]?.fullName).toBe("Found Later");
  });

  it("reports players ESPN can't name and leaves them as they are", async () => {
    await importSeason(db, source, 2015);
    const r = await resolvePlayerNames(db, async () => null, 2026);
    expect(r.named).toEqual([]);
    expect(r.missing).toHaveLength(2);
  });

  it("falls back to ESPN's NFL athlete record for players no longer in the fantasy pool", async () => {
    expect(parseAthlete(2553, { athlete: { id: "2553", displayName: "Old Kicker", position: { abbreviation: "PK" } } })).toEqual({ id: 2553, fullName: "Old Kicker", position: "K" });
    expect(parseAthlete(2553, { athlete: { id: "9999", displayName: "Someone Else" } })).toBeNull();
    await importSeason(db, source, 2015);
    const asked: number[] = [];
    const r = await resolvePlayerNames(db, async () => null, 2026, async (id) => {
      asked.push(id);
      return { athlete: { id: String(id), displayName: `Name ${id}`, position: { abbreviation: "WR" } } };
    });
    expect(r.missing).toEqual([]);
    expect(asked).toHaveLength(2);
  });
});
