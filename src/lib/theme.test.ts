import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, PAPER_PAGE, PRESETS, checks, contrast, isTheme, palette, themeCss } from "./theme";

describe("colour themes", () => {
  it("every preset is easy to read in both looks", () => {
    for (const p of PRESETS) for (const c of checks(p.colors)) expect(c.ratio, `${p.key}: ${c.label}`).toBeGreaterThanOrEqual(c.need);
  });
  it("the gold preset is the built-in look", () => {
    expect(PRESETS[0]!.colors).toEqual(DEFAULT_THEME);
  });
  it("darkens the accent for the light look until it reads on paper", () => {
    const light = palette({ ...DEFAULT_THEME, accent: "#7dd3fc" }).light["--gold"]!;
    expect(contrast(light, PAPER_PAGE)).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps outlines visible (3 to 1) on raised boxes", () => {
    for (const p of PRESETS) {
      const d = palette(p.colors).dark;
      expect(contrast(d["--ctl"]!, d["--ink-3"]!), p.key).toBeGreaterThanOrEqual(3);
    }
  });
  it("writes CSS that the light look's own rules still beat", () => {
    const css = themeCss(DEFAULT_THEME);
    expect(css).toMatch(/^:root\{--color-ink:#0b0d12;/);
    expect(css).toContain('html[data-theme="paper"]:root{--gold:');
  });
  it("checks saved values", () => {
    expect(isTheme(DEFAULT_THEME)).toBe(true);
    expect(isTheme({ ...DEFAULT_THEME, accent: "red" })).toBe(false);
    expect(isTheme({ ...DEFAULT_THEME, page: "#000;}body{x" })).toBe(false);
  });
});
