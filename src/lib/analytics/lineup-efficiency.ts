/**
 * Lineup efficiency: the best lineup a club could have started from its roster that week, against what it started.
 * Needs bench data, so it runs only for seasons with lineupCoverage "full" (2018 on).
 *
 * Slots are filled most-restrictive first: dedicated positions (QB, RB, WR, TE, D/ST, K), then flex slots from the
 * remaining players. For these slot types that order gives the true maximum.
 */
import type { Lineup } from "./types";

/** ESPN lineupSlotCounts keys → which positions may fill the slot. Bench (20) and IR (21) are not slots. */
const SLOT_ELIGIBLE: Record<string, string[]> = {
  "0": ["QB"],
  "2": ["RB"],
  "3": ["RB", "WR"],
  "4": ["WR"],
  "5": ["WR", "TE"],
  "6": ["TE"],
  "7": ["QB", "RB", "WR", "TE"],
  "16": ["D/ST"],
  "17": ["K"],
  "23": ["RB", "WR", "TE"],
};

export type SlotCounts = Record<string, number>;

export type Efficiency = {
  clubId: number;
  scoringPeriod: number;
  actualCenti: number;
  optimalCenti: number;
  /** Points left on the bench: optimal − actual (never negative). */
  benchLossCenti: number;
};

export function optimalLineup(roster: Lineup[], slotCounts: SlotCounts): number {
  const pool = roster.filter((p) => p.slot !== "IR" && p.position).map((p) => ({ pos: p.position!, pts: p.pointsCenti, used: false }));
  pool.sort((a, b) => b.pts - a.pts);
  const slots = Object.entries(slotCounts)
    .filter(([id, n]) => n > 0 && SLOT_ELIGIBLE[id])
    .flatMap(([id, n]) => Array.from({ length: n }, () => SLOT_ELIGIBLE[id]!))
    .sort((a, b) => a.length - b.length); // most restrictive first
  let total = 0;
  for (const eligible of slots) {
    const pick = pool.find((p) => !p.used && eligible.includes(p.pos));
    if (!pick) continue; // empty slot scores 0, as in ESPN
    pick.used = true;
    total += pick.pts;
  }
  return total;
}

export function lineupEfficiency(lineups: Lineup[], slotCounts: SlotCounts): Efficiency[] {
  const groups = new Map<string, Lineup[]>();
  for (const l of lineups) {
    const key = `${l.scoringPeriod}:${l.clubId}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const out: Efficiency[] = [];
  for (const roster of groups.values()) {
    const first = roster[0]!;
    const actual = roster.filter((p) => p.started).reduce((a, p) => a + p.pointsCenti, 0);
    // The optimal lineup can't be worse than what was started.
    const optimal = Math.max(actual, optimalLineup(roster, slotCounts));
    out.push({ clubId: first.clubId, scoringPeriod: first.scoringPeriod, actualCenti: actual, optimalCenti: optimal, benchLossCenti: optimal - actual });
  }
  return out;
}
