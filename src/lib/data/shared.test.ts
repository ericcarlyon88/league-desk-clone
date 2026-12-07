import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { getShowHardwarePoints, setShowHardwarePoints } from "@/lib/settings";
import { clearShared, dataVersion, deepFreeze, shared } from "./shared";
import { enqueue } from "@/lib/jobs/runner";

describe("shared reads", () => {
  it("reuses a read while nothing is written, and reads again after any write", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seedDefaults(db);
      clearShared();
      let reads = 0;
      const read = () => shared(db, "points", async () => (reads++, { show: await getShowHardwarePoints(db) }));
      expect(await read()).toEqual({ show: false });
      expect(await read()).toEqual({ show: false });
      expect(reads).toBe(1);
      // Reads never move the version.
      const v = await dataVersion(db);
      await getShowHardwarePoints(db);
      expect(await dataVersion(db)).toBe(v);
      await setShowHardwarePoints(db, true, "test");
      expect(await read()).toEqual({ show: true });
      expect(reads).toBe(2);
      // A queued job with a key already taken writes nothing and keeps the copy; a new one is a write.
      await enqueue(db, "noop", { dedupeKey: "k" });
      await read();
      expect(reads).toBe(3);
      await enqueue(db, "noop", { dedupeKey: "k" });
      await read();
      expect(reads).toBe(3);
    } finally {
      clearShared();
      await close();
    }
  });

  it("never keeps a failed read", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      clearShared();
      let n = 0;
      const read = () => shared(db, "flaky", async () => { if (n++ === 0) throw new Error("boom"); return n; });
      await expect(read()).rejects.toThrow("boom");
      expect(await read()).toBe(2);
      expect(await read()).toBe(2);
    } finally {
      clearShared();
      await close();
    }
  });

  it("freezes shared copies so no page can change them in place", () => {
    const at = new Date(0);
    const v = deepFreeze({ list: [{ a: 1 }, { a: 2 }], at, m: new Map([[1, 2]]) });
    expect(() => (v.list as { a: number }[]).sort((x, y) => y.a - x.a)).toThrow();
    expect(() => v.list.push({ a: 3 })).toThrow();
    expect(() => ((v.list[0] as { a: number }).a = 5)).toThrow();
    expect(v.at).toBe(at);
    expect(v.list.map((x) => x.a)).toEqual([1, 2]);
  });
});
