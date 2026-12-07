import { describe, expect, it } from "vitest";
import { championTier, renderBanner } from "./division-banner";
import { COLORWAYS, isBannerColors, type BannerColors } from "./banner-colors";

const champ = (titleNo: number) => renderBanner({ kind: "champion", league: "L", year: 2020, team: "Team", owner: "Owner", record: "10-3", seed: 1, titleNo, final: "100.00–90.00" }, { uid: "t", motion: false });

describe("champion banner tiers", () => {
  it("steps up at the 3rd and 5th titles", () => {
    expect([1, 2, 3, 4, 5, 9].map(championTier)).toEqual([1, 1, 2, 2, 3, 3]);
  });
  it("draws titles 1 and 2 alike, adds laurel and fringe from 3, gold felt and a crown from 5", () => {
    const strip = (svg: string) => svg.replace(/\d+(ST|ND|RD|TH) LEAGUE TITLE/, "").replace(/title \d/, "").replace(/<path d="M[^"]*Z"\/>/g, "");
    expect(strip(champ(1))).toEqual(strip(champ(2)));
    expect(champ(3)).toContain("<ellipse");
    expect(champ(2)).not.toContain("<ellipse");
    expect(champ(5)).toContain("#ffe48f");
    expect(champ(4)).not.toContain("#ffe48f");
  });
  it("draws a founder's banner with the founding year, first team and a star per season", () => {
    const svg = renderBanner({ kind: "founder", league: "L", year: 2013, since: 2013, team: "Lace Up", owner: "Eric", seasons: 13 }, { uid: "f", motion: false });
    expect(svg).toContain("FOUNDING MEMBER");
    expect(svg).toContain("FIRST TEAM: LACE UP");
    expect(svg).toContain("13 SEASONS");
  });
});

describe("division banner tiers and colours", () => {
  const div = (division: string, titleNo: number, colors?: BannerColors) => renderBanner({ kind: "division", division, league: "L", year: 2020, team: "Team", owner: "Owner", record: "10-3", seed: 1, titleNo, colors }, { uid: "d", motion: false });
  it("keeps titles 1 and 2 standard, adds laurel from 3, and the champion look with a crown from 5", () => {
    expect(div("East", 2)).not.toContain("<ellipse");
    expect(div("East", 3)).toContain("<ellipse");
    expect(div("East", 4)).not.toContain("#34302a");
    expect(div("East", 5)).toContain("#34302a");
    expect(div("West", 5)).toContain("#34302a");
  });
  it("uses set M by default: ice East, orchid West", () => {
    expect(div("East", 1)).toContain('stop-color="#7df9ff"');
    expect(div("West", 1)).toContain('stop-color="#d946ef"');
  });
  it("lets each division use any colourway, and the top tier go yellow", () => {
    const mix: BannerColors = { east: "c-burgundy", west: "c-burgundy", top: "yellow" };
    expect(div("East", 1, mix)).toContain("#6e0f22");
    expect(div("West", 1, mix)).toContain("#6e0f22");
    expect(div("West", 5, mix)).toContain('stroke="#ffd23f"');
  });
  it("has 26 colourways, each usable on either side", () => {
    expect(COLORWAYS).toHaveLength(26);
    expect(isBannerColors({ east: "m-orchid", west: "m-ice", top: "tinted" })).toBe(true);
    expect(isBannerColors({ east: "nope", west: "m-ice", top: "tinted" })).toBe(false);
  });
});

describe("division banner years", () => {
  const div = (titleNo: number, priorYears?: number[], champion = false) =>
    renderBanner({ kind: "division", division: "East", league: "L", year: 2024, team: "Team", owner: "Owner", record: "10-3", seed: 1, titleNo, priorYears, champion }, { uid: "y", motion: false });
  it("shows the newest year big and earlier years along the foot", () => {
    const svg = div(3, [2016, 2019]);
    expect(svg).toContain(">2024<");
    expect(svg).toContain(">2016 · 2019<");
    expect(svg).toContain("also 2016, 2019");
  });
  it("wraps to four years a line and keeps the league champion tag", () => {
    const svg = div(6, [2014, 2015, 2016, 2018, 2020], true);
    expect(svg).toContain(">2014 · 2015 · 2016 · 2018<");
    expect(svg).toContain(">2020<");
    expect(svg).toContain("LEAGUE CHAMPION</text>");
    expect(svg).toContain("#34302a");
  });
  it("draws a one-title banner with no year line", () => {
    expect(div(1)).not.toContain(" · 20");
  });
});
