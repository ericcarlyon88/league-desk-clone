import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { players } from "@/db/schema";
import { fakePeriod, fakeSeason } from "./fixture.test-helper";
import { importSeason, type SeasonSource } from "./season";

/** The fixture league with every player renamed, as if ESPN's data for that season named them differently. */
const source = (label: string): SeasonSource => ({
  season: async (y) => ({ json: fakeSeason(y) }),
  period: async (_y, p) => ({ json: JSON.parse(JSON.stringify(fakePeriod(p)).replace(/"fullName":"[^"]*"/g, `"fullName":"${label}"`)) }),
});

describe("players across seasons", () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
  afterEach(async () => close());

  it("re-importing an older season doesn't overwrite what a newer season set", async () => {
    await importSeason(db, source("Old Name"), 2025);
    await importSeason(db, source("New Name"), 2026);
    await importSeason(db, source("Old Name"), 2025);
    const rows = (await db.select().from(players)).filter((r) => r.id !== 9001); // 9001: a draft pick with no box score
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.fullName))).toEqual(new Set(["New Name"]));
    expect(new Set(rows.map((r) => r.lastSeason))).toEqual(new Set([2026]));
  });
});
