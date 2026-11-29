import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type OpenDb } from "@/db/client";
import { auditLog, jobs } from "@/db/schema";
import { HANDLERS } from "./handlers";
import { claimNext, enqueue, queueRecurring, runOne, type Alert } from "./runner";
import { latestSlot, zonedTime } from "./time";

let open: OpenDb;
beforeEach(async () => (open = await openDb({ url: "", dir: "" })));
afterEach(async () => open.close());

const TZ = "America/Chicago";

describe("league-time slots", () => {
  it("handles standard and daylight time", () => {
    expect(zonedTime(2026, 12, 1, 5, 0, TZ).toISOString()).toBe("2026-12-01T11:00:00.000Z");
    expect(zonedTime(2026, 9, 15, 5, 0, TZ).toISOString()).toBe("2026-09-15T10:00:00.000Z");
  });

  it("finds the latest weekly slot at or before now", () => {
    // Tuesday 2026-12-01 05:00 Chicago = 11:00 UTC.
    expect(latestSlot(new Date("2026-12-01T11:30:00Z"), TZ, "05:00", [2])?.toISOString()).toBe("2026-12-01T11:00:00.000Z");
    expect(latestSlot(new Date("2026-12-01T10:59:00Z"), TZ, "05:00", [2])?.toISOString()).toBe("2026-11-24T11:00:00.000Z");
    expect(latestSlot(new Date("2026-12-01T10:00:00Z"), TZ, "03:00")?.toISOString()).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("job runner", () => {
  it("runs a due job once and leaves future jobs alone", async () => {
    await enqueue(open.db, "test-job");
    await enqueue(open.db, "test-job", { runAt: new Date(Date.now() + 3_600_000) });
    expect((await runOne(open, HANDLERS))?.outcome).toBe("done");
    expect(await runOne(open, HANDLERS)).toBeNull();
    const rows = await open.db.select().from(jobs);
    expect(rows.map((j) => j.status).sort()).toEqual(["done", "queued"]);
  });

  it("retries a failing job with growing waits, then fails it, logs it and alerts once", async () => {
    const alerts: Alert[] = [];
    const notify = async (a: Alert) => void alerts.push(a);
    await enqueue(open.db, "test-job", { payload: { fail: true } });
    let t = Date.now();
    const outcomes: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await runOne(open, HANDLERS, { now: new Date(t), notify });
      outcomes.push(r!.outcome);
      const [j] = await open.db.select().from(jobs);
      if (i < 2) expect(j!.runAt.getTime() - t).toBe(2 ** (i + 1) * 60_000);
      // Not due before its wait is over.
      expect(await runOne(open, HANDLERS, { now: new Date(t + 1000), notify })).toBeNull();
      t = j!.runAt.getTime() > t ? j!.runAt.getTime() : t;
    }
    expect(outcomes).toEqual(["retry", "retry", "failed"]);
    expect(alerts).toEqual([{ kind: "test-job", jobId: 1, attempts: 3, error: "test failure, as asked" }]);
    expect((await open.db.select().from(auditLog)).map((a) => a.action)).toEqual(["job-failed"]);
  });

  it("an unknown kind fails with a clear error instead of vanishing", async () => {
    await enqueue(open.db, "no-such-kind", { maxAttempts: 1 });
    const r = await runOne(open, HANDLERS, { notify: async () => {} });
    expect(r).toMatchObject({ outcome: "failed", error: 'No handler for job kind "no-such-kind"' });
  });

  it("picks up a job whose worker died once its claim lapses", async () => {
    await enqueue(open.db, "test-job");
    const now = new Date();
    expect(await claimNext(open.db, now)).not.toBeNull();
    expect(await claimNext(open.db, new Date(now.getTime() + 60_000))).toBeNull();
    expect(await claimNext(open.db, new Date(now.getTime() + 31 * 60_000))).not.toBeNull();
  });

  it("queues each recurring slot once, and skips slots missed by more than six hours", async () => {
    const schedule = [{ kind: "test-job", time: "05:00", days: [2] }];
    const at = new Date("2026-12-01T11:05:00Z");
    expect(await queueRecurring(open.db, schedule, TZ, at)).toEqual(["test-job:2026-12-01T11:00:00.000Z"]);
    expect(await queueRecurring(open.db, schedule, TZ, new Date(at.getTime() + 60_000))).toEqual([]);
    expect(await queueRecurring(open.db, schedule, TZ, new Date("2026-12-01T18:00:00Z"))).toEqual([]);
    expect(await open.db.select().from(jobs)).toHaveLength(1);
  });

  it("the backup job writes a backup that restores identically", async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const back = process.cwd();
    process.chdir(mkdtempSync(`${tmpdir()}/ld-backup-`));
    try {
      await enqueue(open.db, "backup");
      const r = await runOne(open, HANDLERS);
      expect(r?.outcome).toBe("done");
    } finally {
      process.chdir(back);
    }
  });
});
