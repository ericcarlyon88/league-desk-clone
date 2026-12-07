import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { setBannerColors, setHardwareStyle, setShowHardwarePoints } from "@/lib/settings";
import { DEFAULT_BANNER_COLORS } from "@/components/hardware/banner-colors";
import { asStep, byAwardAndStep, getHardwareLook, heldMark, highlightRank, shownPoints, type HardwareLook } from "./display";
import { shortRule } from "./short-rules";

const look = (over: Partial<HardwareLook> = {}): HardwareLook => ({ style: "cards", showPoints: true, bannerColors: DEFAULT_BANNER_COLORS, ...over });
const sacko = { id: "the-sacko", name: "The Sacko", tier: "waiverwire" as const, status: "enabled" as const, description: "Finished last." };

describe("hardware display", () => {
  it("reads the site's hardware look in one go", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seedDefaults(db);
      expect(await getHardwareLook(db)).toEqual({ style: "cards", showPoints: false, bannerColors: DEFAULT_BANNER_COLORS });
      const colors = { east: "i-orange", west: "i-blue", top: "yellow" as const };
      await setHardwareStyle(db, "rings", "test");
      await setShowHardwarePoints(db, true, "test");
      await setBannerColors(db, colors, "test");
      expect(await getHardwareLook(db)).toEqual({ style: "rings", showPoints: true, bannerColors: colors });
    } finally {
      await close();
    }
  });

  it("prints points only when the look shows them", () => {
    expect(shownPoints(look(), 100)).toBe("+100");
    expect(shownPoints(look(), -40)).toBe("−40");
    expect(shownPoints(look(), 0)).toBe("");
    expect(shownPoints(look({ showPoints: false }), 100)).toBe("");
  });

  it("builds a held award's flip card from the look and the award", () => {
    expect(heldMark(look({ style: "rings" }), sacko, { points: -40, width: 110 })).toEqual({
      style: "rings",
      award: { id: "the-sacko", name: "The Sacko", tier: "waiverwire", pts: "−40" },
      step: null,
      state: "earned",
      width: 110,
      back: { title: "The Sacko", rule: shortRule(sacko) },
    });
    const m = heldMark(look({ showPoints: false }), { ...sacko, status: "archived" }, { points: -40, step: "gold", width: 90, title: "Sacko · gold" });
    expect(m.award.pts).toBe("");
    expect(m.state).toBe("retired");
    expect(m.step).toBe("gold");
    expect(m.back.title).toBe("Sacko · gold");
    expect(heldMark(look(), { ...sacko, status: "disabled" }, { points: 1, width: 1 }).state).toBe("paused");
  });

  it("groups grants by award and step in first-seen order", () => {
    const g = (awardId: string, step: string | null, n: number) => ({ awardId, step, n, award: { id: awardId } });
    const spots = byAwardAndStep([g("a", null, 1), g("b", "gold", 2), g("a", null, 3), g("b", "silver", 4), g("b", "gold", 5)]);
    expect(spots.map((s) => [s.award.id, s.step, s.list.map((x) => x.n)])).toEqual([
      ["a", null, [1, 3]],
      ["b", "gold", [2, 5]],
      ["b", "silver", [4]],
    ]);
    expect(asStep(undefined)).toBeNull();
  });

  it("ranks the rarest tiers first for highlights, founder third", () => {
    expect(["founder", "waiverwire", "dynasty", "allpro", "nonsense"].sort((a, b) => highlightRank(a) - highlightRank(b))).toEqual(["dynasty", "allpro", "founder", "waiverwire", "nonsense"]);
  });
});
