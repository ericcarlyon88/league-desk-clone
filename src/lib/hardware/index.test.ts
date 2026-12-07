import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { seedDefaults } from "@/db/seed-defaults";
import { AWARDS, GLYPHS, renderCard, renderRing } from "@/components/hardware/hardware-art";
import { heldState, listAwards, pointsLabel } from "./index";

describe("hardware catalog", () => {
  it("seeds the 70 approved awards (62 + 4 banners + 4 player awards) in catalog order with their points", async () => {
    const { db, close } = await openDb({ url: "", dir: "" });
    try {
      await seedDefaults(db);
      await seedDefaults(db); // idempotent
      const list = await listAwards(db);
      expect(list).toHaveLength(70);
      expect(list[0]?.id).toBe("original");
      expect(list[0]?.tier).toBe("founder");
      expect(list[0]?.points).toBe(0);
      expect(list[1]?.id).toBe("founder-banner");
      expect(list[2]?.id).toBe("dynasty");
      expect(list.at(-1)?.tier).toBe("waiverwire");
      const sacko = list.find((a) => a.id === "the-sacko");
      expect(sacko?.points).toBe(-40);
      expect(list.find((a) => a.id === "career-wins")?.steps?.map((s) => s.points)).toEqual([10, 20, 35]);
      expect(list.every((a) => a.status === "enabled" && a.artKey === a.id)).toBe(true);
    } finally {
      await close();
    }
  });

  it("draws every award, and hides the points badge when points are hidden", () => {
    for (const a of AWARDS) expect(GLYPHS[a.id], a.id).toBeTruthy();
    const shown = renderCard({ awardId: "the-sacko", tier: "waiverwire", name: "The Sacko", pts: "−40", animate: false });
    const hidden = renderCard({ awardId: "the-sacko", tier: "waiverwire", name: "The Sacko", pts: "", animate: false });
    expect(shown).toContain("−40");
    expect(hidden).not.toContain("M83 6 L92.5");
    expect(renderRing({ awardId: "dynasty", tier: "dynasty", name: "Dynasty", pts: "", animate: false })).toContain("<svg");
  });

  it("labels points with a real minus sign and maps admin status to the drawn state", () => {
    expect(pointsLabel(100)).toBe("+100");
    expect(pointsLabel(-40)).toBe("−40");
    expect(pointsLabel(0)).toBe("");
    expect(heldState("enabled")).toBe("earned");
    expect(heldState("disabled")).toBe("paused");
    expect(heldState("archived")).toBe("retired");
  });
});
