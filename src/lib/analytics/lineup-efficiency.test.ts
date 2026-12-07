import { describe, expect, it } from "vitest";
import { lineupEfficiency, optimalLineup } from "./lineup-efficiency";
import type { Lineup } from "./types";

const p = (pos: string, pts: number, started: boolean, slot = started ? pos : "BE"): Lineup => ({
  scoringPeriod: 1, clubId: 1, playerId: Math.floor(Math.random() * 1e9), slot, started, pointsCenti: pts, position: pos,
});
// QB, RB, WR, TE, FLEX
const SLOTS = { "0": 1, "2": 1, "4": 1, "6": 1, "23": 1, "20": 6 };

describe("lineup efficiency", () => {
  it("fills dedicated slots first, then flex from the rest", () => {
    const roster = [p("QB", 2000, true), p("RB", 1000, true), p("WR", 900, true), p("TE", 500, true), p("WR", 800, true, "FLEX"),
      p("RB", 1500, false), p("TE", 700, false), p("QB", 2500, false)];
    // Best: QB 25 + RB 15 + WR 9 + TE 7 + FLEX (RB 10) = 66
    expect(optimalLineup(roster, SLOTS)).toBe(6600);
    const [e] = lineupEfficiency(roster, SLOTS);
    expect(e).toMatchObject({ actualCenti: 5200, optimalCenti: 6600, benchLossCenti: 1400 });
  });

  it("never reports a negative bench loss and ignores IR", () => {
    const roster = [p("QB", 1000, true), p("RB", 1000, true), p("WR", 1000, true), p("TE", 1000, true), p("RB", 1000, true, "FLEX"),
      p("RB", 9000, false, "IR")];
    const [e] = lineupEfficiency(roster, SLOTS);
    expect(e!.benchLossCenti).toBe(0);
  });
});
