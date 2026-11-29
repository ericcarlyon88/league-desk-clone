import { afterEach, beforeEach, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { importSeason } from "@/lib/import/season";
import { fakePeriod, fakeSeason } from "@/lib/import/fixture.test-helper";
import { seasonHealth } from "./health";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

it("reports each season's verification, gaps and transaction check", async () => {
  await importSeason(db, { season: async (y) => ({ json: fakeSeason(y) }), period: async (_y, p) => ({ json: fakePeriod(p) }) }, 2025);
  const [s] = await seasonHealth(db);
  expect(s).toMatchObject({ year: 2025, verified: true, status: "complete", problems: 0, incompleteLineups: 0, handFilled: 0, transactions: "none" });
});
