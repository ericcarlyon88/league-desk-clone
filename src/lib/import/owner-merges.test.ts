import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { awardGrants, awards, clubs, owners, seasons, seasonTeams } from "@/db/schema";
import { applyOwnerMerges, applyOwnerNames, canonicalMember } from "./owner-merges";
import { loadLeagueConfig } from "@/config/league";

const A = "{AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA}";
const B = "{BBBBBBBB-BBBB-BBBB-BBBB-BBBBBBBBBBBB}";

describe("owner merges", () => {
  it("files a member under the person it belongs to, case-insensitively", () => {
    const merges = [{ into: B, from: [A] }];
    expect(canonicalMember(A, merges)).toBe(B);
    expect(canonicalMember(A.toLowerCase(), merges)).toBe(B);
    expect(canonicalMember(B, merges)).toBe(B);
  });

  it("moves teams and trophies to the kept owner, retires the duplicate, and changes nothing the second time", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      const [a] = await db.insert(owners).values({ displayName: "Old account", espnMemberId: A }).returning();
      const [b] = await db.insert(owners).values({ displayName: "New account", espnMemberId: B }).returning();
      await db.insert(clubs).values([{ id: 1 }, { id: 2 }]);
      await db.insert(seasons).values([{ year: 2013 }, { year: 2014 }]);
      await db.insert(seasonTeams).values([
        { season: 2013, clubId: 1, ownerId: a!.id, name: "First stint" },
        { season: 2014, clubId: 2, ownerId: b!.id, name: "Second stint" },
      ]);
      await db.insert(awards).values({ id: "original", name: "Original", tier: "rookie", description: "x" });
      await db.insert(awardGrants).values({ awardId: "original", season: 2013, clubId: 1, ownerId: a!.id, reason: "x" });

      const first = await applyOwnerMerges(db, [{ into: B, from: [A], name: "Same Person" }], "test");
      expect(first[0]!.moved).toEqual({ teams: 1, grants: 1 });
      const teams = await db.select().from(seasonTeams);
      expect(new Set(teams.map((t) => t.ownerId))).toEqual(new Set([b!.id]));
      expect((await db.select().from(awardGrants))[0]!.ownerId).toBe(b!.id);
      expect((await db.select().from(owners).where(eq(owners.id, a!.id)))[0]!.active).toBe(false);
      expect((await db.select().from(owners).where(eq(owners.id, b!.id)))[0]!.displayName).toBe("Same Person");

      const second = await applyOwnerMerges(db, [{ into: B, from: [A], name: "Same Person" }], "test");
      expect(second[0]!.moved).toEqual({ teams: 0, grants: 0 });
    } finally {
      await close();
    }
  });

  it("applies the league file's display names, and only once", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await db.insert(owners).values({ displayName: "jack sweet", espnMemberId: A });
      expect(await applyOwnerNames(db, { [A]: "Jack Sweet", [B]: "Nobody" }, "test")).toBe(1);
      expect((await db.select().from(owners))[0]!.displayName).toBe("Jack Sweet");
      expect(await applyOwnerNames(db, { [A]: "Jack Sweet" }, "test")).toBe(0);
    } finally {
      await close();
    }
  });

  it("the league file's merges are well-formed", () => {
    const cfg = loadLeagueConfig("league-of-champs");
    expect(cfg.ownerMerges.length).toBeGreaterThan(0);
    for (const m of cfg.ownerMerges) expect(m.from).not.toContain(m.into);
  });
});
