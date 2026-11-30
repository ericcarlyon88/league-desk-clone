import { describe, expect, it } from "vitest";
import { AWARDS, TIER_ORDER, type MarkState } from "./hardware-art";
import { STYLES, isHardwareStyle, renderStyled, viewBoxOf } from "./hardware-styles";

describe("hardware styles", () => {
  it("draws every award in every style and state, named for screen readers", () => {
    const states: MarkState[] = ["earned", "locked", "paused", "retired"];
    for (const s of STYLES) {
      for (const a of AWARDS) {
        for (const state of states) {
          const svg = renderStyled(s.key, { awardId: a.id, tier: a.tier, name: a.name, pts: a.pts, step: a.steps ? "gold" : null, state, animate: false, uid: "t" });
          expect(svg.startsWith("<svg"), `${s.key} ${a.id}`).toBe(true);
          expect(svg).toContain(`aria-label="${a.name.replace(/&/g, "&amp;")}`);
          expect(svg).not.toContain("NaN");
          expect(svg).not.toContain("undefined");
        }
      }
    }
  });

  it("hides the points when the label is empty, and shows them when given (rings never show points)", () => {
    for (const s of STYLES.filter((x) => x.key !== "rings")) {
      const shown = renderStyled(s.key, { awardId: "the-sacko", tier: "waiverwire", name: "The Sacko", pts: "−40", animate: false });
      const hidden = renderStyled(s.key, { awardId: "the-sacko", tier: "waiverwire", name: "The Sacko", pts: "", animate: false });
      expect(shown, s.key).toContain("−40");
      expect(hidden, s.key).not.toContain("−40");
    }
  });

  it("only earned marks move, and only when motion is on", () => {
    for (const s of STYLES.filter((x) => x.draft)) {
      const a = { awardId: "dynasty", tier: "dynasty" as const, name: "Dynasty", pts: "" };
      expect(renderStyled(s.key, { ...a, animate: true }), s.key).toContain("<animate");
      expect(renderStyled(s.key, { ...a, animate: false }), s.key).not.toContain("<animate");
      expect(renderStyled(s.key, { ...a, animate: true, state: "paused" }), s.key).not.toContain("<animate");
    }
  });

  it("knows every style, and the Founder tier comes first", () => {
    expect(STYLES.map((s) => s.key)).toEqual(["cards", "rings", "banners", "medals", "pins", "plaques"]);
    expect(isHardwareStyle("medals")).toBe(true);
    expect(isHardwareStyle("posters")).toBe(false);
    expect(viewBoxOf("pins")[2]).toBeGreaterThan(0);
    expect(TIER_ORDER[0]).toBe("founder");
    expect(AWARDS.find((a) => a.id === "original")?.tier).toBe("founder");
  });
});
