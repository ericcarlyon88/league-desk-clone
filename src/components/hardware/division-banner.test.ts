import { describe, expect, it } from "vitest";
import { championTier, renderBanner } from "./division-banner";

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

describe("division banner tiers", () => {
  const div = (division: string, titleNo: number) => renderBanner({ kind: "division", division, league: "L", year: 2020, team: "Team", owner: "Owner", record: "10-3", seed: 1, titleNo }, { uid: "d", motion: false });
  it("keeps titles 1 and 2 standard, adds laurel from 3 and a crown on a deeper felt from 5", () => {
    expect(div("East", 2)).not.toContain("<ellipse");
    expect(div("East", 3)).toContain("<ellipse");
    expect(div("East", 4)).not.toContain("#8f0015");
    expect(div("East", 5)).toContain("#8f0015");
    expect(div("West", 5)).toContain("#06248a");
  });
  it("uses gold extras for East and chrome for West", () => {
    expect(div("East", 3)).toContain('fill="#f2c14e" opacity="0.95"');
    expect(div("West", 3)).toContain('fill="#e6eef8" opacity="0.95"');
  });
});
