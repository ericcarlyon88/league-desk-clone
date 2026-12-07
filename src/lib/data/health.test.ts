import { afterEach, beforeEach, expect, it } from "vitest";
import { openDb, type Db } from "@/db/client";
import { importSeason } from "@/lib/import/season";
import { fakePeriod, fakeSeason } from "@/lib/import/fixture.test-helper";
import { jobs } from "@/db/schema";
import { dismissFailedJobs, failedJobs, seasonHealth } from "./health";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await openDb({ url: "", dir: "" })));
afterEach(async () => close());

it("reports each season's verification, gaps and transaction check", async () => {
  await importSeason(db, { season: async (y) => ({ json: fakeSeason(y) }), period: async (_y, p) => ({ json: fakePeriod(p) }) }, 2025);
  const [s] = await seasonHealth(db);
  expect(s).toMatchObject({ year: 2025, verified: true, status: "complete", problems: 0, incompleteLineups: 0, handFilled: 0, transactions: "none" });
});

it("lists failed jobs until an admin marks them as seen, leaving other jobs alone", async () => {
  const at = new Date("2026-11-30T18:00:00Z");
  const [a, b, ok] = (await db
    .insert(jobs)
    .values([
      { kind: "test-job", runAt: at, status: "failed", lastError: "test failure, as asked" },
      { kind: "refresh-live", runAt: at, status: "failed", lastError: "ESPN 503" },
      { kind: "backup", runAt: at, status: "done" },
    ])
    .returning({ id: jobs.id })) as [{ id: number }, { id: number }, { id: number }];
  expect((await failedJobs(db)).map((j) => j.id)).toEqual([a.id, b.id]);
  expect(await dismissFailedJobs(db, [a.id, ok.id], "eric")).toEqual([a.id]);
  expect((await failedJobs(db)).map((j) => j.id)).toEqual([b.id]);
});
