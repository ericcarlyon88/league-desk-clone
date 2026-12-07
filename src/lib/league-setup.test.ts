import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { applyOverrides, cleanSvg, league, loadLeagueConfig, setLeagueOverrides } from "@/config/league";
import { parseLeagueId, readProbe } from "@/lib/espn/probe";
import { fakeSeason } from "@/lib/import/fixture.test-helper";
import { relabelAward, relabelDivisions, trophyPlural } from "@/lib/hardware/league-names";
import { cleanCookies, cookieSource, espnAuth, loadLeagueSetup, saveEspnCookies, saveLeagueSetup } from "./league-setup";

describe("the blank template", () => {
  it("is a valid league file with no league connected and nothing league-specific", () => {
    const t = loadLeagueConfig("template");
    expect(t.espnLeagueId).toBe("");
    expect(t.ownerNames).toEqual({});
    expect(t.ownerMerges).toEqual([]);
    expect(t.headerLogo).toBeUndefined();
    expect(JSON.stringify(t)).not.toMatch(/Champs|1374431/);
  });
  it("leaves the main league's settings as they were (East, West, The Champs Cup)", () => {
    const c = loadLeagueConfig("template");
    expect(c.divisionNames).toEqual({ east: "East", west: "West" });
    expect(c.trophyName).toBe("The Champs Cup");
  });
});

describe("League setup's values over the league file", () => {
  const base = loadLeagueConfig("template");
  it("changes nothing when nothing is saved", () => {
    expect(applyOverrides(base, {})).toEqual(base);
  });
  it("sets names and ESPN league, and adds owner names to the file's", () => {
    const out = applyOverrides({ ...base, ownerNames: { "{A}": "File name" } }, { leagueName: "Family League", espnLeagueId: "243008", ownerNames: { "{B}": "Setup name" } });
    expect(out.leagueName).toBe("Family League");
    expect(out.espnLeagueId).toBe("243008");
    expect(out.ownerNames).toEqual({ "{A}": "File name", "{B}": "Setup name" });
    expect("headerLogoSvg" in out).toBe(false);
  });
  it("are saved in the database and loaded by every process", async () => {
    const { db, close } = await openDb({ dir: "" });
    try {
      await saveLeagueSetup(db, { leagueName: "Family League", espnLeagueId: "243008" }, "test");
      await saveLeagueSetup(db, { tagline: "Hi" }, "test"); // keeps the rest
      setLeagueOverrides({});
      expect(league().leagueName).not.toBe("Family League");
      const loaded = await loadLeagueSetup(db);
      expect(loaded).toEqual({ leagueName: "Family League", espnLeagueId: "243008", tagline: "Hi" });
      expect(league().leagueName).toBe("Family League");
    } finally {
      setLeagueOverrides({});
      await close();
    }
  });
});

describe("ESPN cookies", () => {
  const swid = "{ABCDEF12-3456-7890-ABCD-EF1234567890}";
  it("cleans what people paste", () => {
    expect(cleanCookies(' espn_s2="AEB%2Fxyz" ', "abcdef12-3456-7890-abcd-ef1234567890")).toEqual({ espnS2: "AEB%2Fxyz", swid });
    expect(cleanCookies("AEBxyz;", `SWID=${swid}`)).toEqual({ espnS2: "AEBxyz", swid });
  });
  it("refuses values that can't be right", () => {
    expect(() => cleanCookies("has space", swid)).toThrow(/espn_s2/);
    expect(() => cleanCookies("AEB", "{not-a-guid}")).toThrow(/SWID/);
  });
  it("saved cookies win over the environment, and the page only learns where they come from", async () => {
    const { db, close } = await openDb({ dir: "" });
    try {
      await loadLeagueSetup(db);
      expect(cookieSource()).not.toBe("saved");
      await saveEspnCookies(db, { espnS2: "S2", swid }, "test");
      expect(espnAuth()).toEqual({ espnS2: "S2", swid });
      expect(cookieSource()).toBe("saved");
    } finally {
      const fresh = await openDb({ dir: "" });
      await loadLeagueSetup(fresh.db); // clears the saved cookies for the other tests
      await fresh.close();
      await close();
    }
  });
});

describe("the ESPN connection check", () => {
  it("reads the league ID from the number or a league page address", () => {
    expect(parseLeagueId("243008")).toBe("243008");
    expect(parseLeagueId("https://fantasy.espn.com/football/league?leagueId=243008&seasonId=2026")).toBe("243008");
    expect(parseLeagueId("https://fantasy.espn.com/football/team?seasonId=2026&leagueId=243008&teamId=3")).toBe("243008");
    expect(parseLeagueId("my league")).toBeNull();
  });
  it("reads name, seasons, divisions and members from ESPN's answer", () => {
    const json = { ...fakeSeason(2026), settings: { ...fakeSeason(2026).settings, name: " Family League " }, status: { previousSeasons: [2021, 2019, 2020] } };
    const p = readProbe("243008", 2026, json, new Date("2026-12-06T00:00:00Z"));
    expect(p).toMatchObject({ leagueId: "243008", season: 2026, name: "Family League", seasons: [2019, 2020, 2021, 2026], teams: 4 });
    expect(p.divisions).toEqual([{ id: 0, name: "East" }, { id: 1, name: "West" }]);
    expect(p.members).toHaveLength(4);
  });
});

describe("league names in fixed text", () => {
  it("changes nothing for an East/West league with The Champs Cup", () => {
    const t = "Won the Champs Cup. A banner for every East division title; West too. Hangs beside The Champs Cup.";
    expect(relabelAward(t)).toBe(t);
    expect(trophyPlural()).toBe("Champs Cups");
  });
  it("uses the league's own names", () => {
    setLeagueOverrides({ divisionNames: { east: "AFC", west: "NFC" }, trophyName: "The Family Cup" });
    try {
      expect(relabelDivisions("East and West; EAST")).toBe("AFC and NFC; AFC");
      expect(relabelAward("Won the Champs Cup. Hangs beside The Champs Cup. More Champs Cups.")).toBe("Won the Family Cup. Hangs beside The Family Cup. More Family Cups.");
      expect(trophyPlural()).toBe("Family Cups");
    } finally {
      setLeagueOverrides({});
    }
  });
});

describe("uploaded logos", () => {
  it("accepts a plain SVG and refuses scripts and outside links", () => {
    expect(cleanSvg('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(#g)" d="M0 0h1"/></svg>')).toMatch(/^<svg/);
    expect(() => cleanSvg("<svg><script>alert(1)</script></svg>")).toThrow();
    expect(() => cleanSvg('<svg onload="x()"></svg>')).toThrow();
    expect(() => cleanSvg('<svg><image href="https://example.com/a.png"/></svg>')).toThrow();
    expect(() => cleanSvg("<html></html>")).toThrow();
  });
});
