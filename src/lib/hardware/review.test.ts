import { afterEach, beforeEach, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { openDb, type Db } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { awards, auditLog } from "@/db/schema";
import { getPlayerPillLook } from "@/lib/settings";
import { applyReview, reviewData } from "./review";
import type { League } from "@/lib/site/model";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => {
  ({ db, close } = await openDb({ url: "", dir: "" }));
  await seedDefaults(db);
});
afterEach(async () => close());

const L = {} as League;
async function page() {
  const d = await reviewData(db, L, [], { canSave: true, canChangePills: true });
  return { d, list: d.awards.map((a) => ({ ...a })) };
}

it("serves the live awards with player pills and a fingerprint", async () => {
  const { d } = await page();
  expect(d.awards.length).toBeGreaterThan(60);
  expect(d.pills.awards.map((a) => a.id)).toContain("finals-mvp");
  expect(d.pills.look).toBe("tag");
  expect(d.snapshot).toMatch(/^[0-9a-z]+$/);
});

it("saves edits, order and the pill look, and reports what needs code", async () => {
  const { d, list } = await page();
  const champs = list.find((a) => a.id === "the-champs-cup")!;
  champs.points = 120;
  champs.name = "The Champs Cup!";
  const sacko = list.find((a) => a.id === "the-sacko")!;
  sacko.status = "disabled";
  const ladder = list.find((a) => a.steps?.length)!;
  ladder.steps = ladder.steps!.map((s, i) => ({ ...s, points: 10 * (i + 1) }));
  list.find((a) => a.id === "goose-egg")!.tier = "milestone";
  // Move the last award to the front.
  list.unshift(list.pop()!);
  const json = JSON.stringify({ basedOn: d.snapshot, awards: [...list, { id: "new-award", name: "Brand New", added: true }], deleted: [], pillLook: "plaque" });
  const r = await applyReview(db, json, "eric", { canChangePills: true });
  expect(r.error).toBeUndefined();
  const rows = await db.select().from(awards).orderBy(asc(awards.sortOrder));
  expect(rows[0]!.id).toBe(list[0]!.id);
  const by = new Map(rows.map((x) => [x.id, x]));
  expect(by.get("the-champs-cup")).toMatchObject({ points: 120, name: "The Champs Cup!" });
  expect(by.get("the-sacko")!.status).toBe("disabled");
  expect(by.get(ladder.id)!.steps!.map((s) => s.points)).toEqual([10, 20, 30]);
  expect(by.get(ladder.id)!.points).toBe(30);
  expect(by.get("goose-egg")!.tier).not.toBe("milestone");
  expect(await getPlayerPillLook(db)).toBe("plaque");
  expect(r.skipped.join(" ")).toMatch(/Brand New.*code rule/);
  expect(r.skipped.join(" ")).toMatch(/milestone tier/);
  expect((await db.select().from(auditLog).where(eq(auditLog.action, "award-edited"))).length).toBeGreaterThan(3);
});

it("refuses a save made against an older list", async () => {
  const { list } = await page();
  const r = await applyReview(db, JSON.stringify({ basedOn: "old", awards: list }), "eric", { canChangePills: true });
  expect(r.error).toMatch(/changed since/);
});

it("leaves the pill look alone for an editor", async () => {
  const { d, list } = await page();
  const r = await applyReview(db, JSON.stringify({ basedOn: d.snapshot, awards: list, pillLook: "laurel" }), "ed", { canChangePills: false });
  expect(r.skipped.join(" ")).toMatch(/only an owner/);
  expect(await getPlayerPillLook(db)).toBe("tag");
});
