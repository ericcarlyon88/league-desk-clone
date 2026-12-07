import { describe, expect, it } from "vitest";
import { STYLES, renderStyled } from "./hardware-styles";

const founder = (style: (typeof STYLES)[number]["key"], seasons?: number, state: "earned" | "locked" = "earned") =>
  renderStyled(style, { awardId: "original", tier: "founder", name: "Original", pts: "", animate: true, uid: "t", state, founder: seasons === undefined ? undefined : { since: 2013, seasons } });
const stars = (svg: string) => (svg.match(/<g id="fot-stars">([\s\S]*?)<\/g>/)?.[1]?.match(/<path /g) ?? []).length;

describe("Founder art", () => {
  it("draws one star per season in every style, and the laurel", () => {
    for (const s of STYLES) {
      const svg = founder(s.key, 13);
      expect(stars(svg), s.key).toBe(13);
      expect(svg).toContain('class="founder"');
    }
  });
  it("grows with the league", () => {
    expect(stars(founder("cards", 14))).toBe(14);
  });
  it("draws the laurel but no stars without the league's numbers", () => {
    const svg = founder("rings");
    expect(svg).toContain('class="founder"');
    expect(stars(svg)).toBe(0);
  });
  it("leaves a locked Founder and every other award alone", () => {
    expect(founder("cards", 13, "locked")).not.toContain('class="founder"');
    expect(renderStyled("cards", { awardId: "dynasty", tier: "dynasty", name: "Dynasty", pts: "+150" })).not.toContain('class="founder"');
  });
  it("prints the founding year and seasons on the card", () => {
    expect(founder("cards", 13)).toContain("EST. 2013 · 13 SEASONS");
  });
});
