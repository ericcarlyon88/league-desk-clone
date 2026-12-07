import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { matchups } from "@/db/schema";
import { importSeason, type SeasonSource } from "@/lib/import/season";
import { fakePeriod, fakeSeason } from "@/lib/import/fixture.test-helper";
import { verifyBackup, writeBackup } from "./backup";
import { allFingerprints, compareFingerprints } from "./fingerprint";

const source: SeasonSource = { season: async (y) => ({ json: fakeSeason(y) }), period: async (_y, p) => ({ json: fakePeriod(p) }) };

describe("integrity", () => {
  it("a repeat import and a fresh database give identical fingerprints; a one-hundredth change does not", async () => {
    const a = await openDb({ url: "", dir: "" });
    const b = await openDb({ url: "", dir: "" });
    try {
      await importSeason(a.db, source, 2025);
      await importSeason(b.db, source, 2025);
      await importSeason(b.db, source, 2025);
      expect(compareFingerprints(await allFingerprints(a.db), await allFingerprints(b.db))).toEqual([{ year: 2025, same: true }]);
      await b.db.update(matchups).set({ homePointsCenti: 12001 }).where(eq(matchups.espnMatchupId, 1));
      expect(compareFingerprints(await allFingerprints(a.db), await allFingerprints(b.db))[0]?.same).toBe(false);
    } finally {
      await a.close();
      await b.close();
    }
  });

  it("a backup restores to an identical database", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ld-bak-"));
    const open = await openDb({ url: "", dir: "" });
    try {
      await importSeason(open.db, source, 2025);
      const file = await writeBackup(open, dir);
      const r = await verifyBackup(open, file);
      expect({ s: r.seasons, t: r.tables.filter((x) => !x.same) }).toEqual({ s: [{ year: 2025, same: true }], t: [] });
      expect(r.tables.find((t) => t.table === "lineup_entries")?.original).toBeGreaterThan(0);
    } finally {
      await open.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
