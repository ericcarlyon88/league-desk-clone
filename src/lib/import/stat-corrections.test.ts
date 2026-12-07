import { describe, expect, it } from "vitest";
import { explainGap, scoringItemsOf, type SideTally } from "./stat-corrections";

// The league's real rules for the stats below (ESPN settings.scoringSettings.scoringItems): a reception is 1 point,
// a blocked kick or punt returned for a touchdown 6 (stat 93), an interception (95) and a sack (99) score only for a
// D/ST (slot 16).
const settings = {
  scoringSettings: {
    scoringItems: [
      { statId: 53, points: 1, isReverseItem: false },
      { statId: 95, points: 0, pointsOverrides: { "16": 2 }, isReverseItem: false },
      { statId: 93, points: 6, pointsOverrides: { "16": 6 }, isReverseItem: false },
      { statId: 99, points: 0, pointsOverrides: { "16": 1 }, isReverseItem: false },
    ],
  },
};
const items = scoringItemsOf(settings);

// 2021 week 14, club 4: ESPN's score is 124.75; the starters add up to 118.75 now. ESPN's game-day tally has a
// blocked-kick return touchdown that no starter has any more (the Bears D/ST's, taken away after the game).
const week14of2021: SideTally = {
  scoringPeriod: 14,
  clubId: 4,
  scoreByStat: { "93": 1, "95": 0, "99": 3, "53": 21 },
  starters: [
    { slotId: 23, stats: { "53": 3 } }, // Nick Chubb
    { slotId: 0, stats: {} }, // Patrick Mahomes
    { slotId: 2, stats: { "53": 5 } }, // Josh Jacobs
    { slotId: 4, stats: { "53": 5 } }, // Diontae Johnson
    { slotId: 4, stats: { "53": 6 } }, // DJ Moore
    { slotId: 2, stats: {} }, // Sony Michel
    { slotId: 6, stats: { "53": 2 } }, // Jared Cook
    { slotId: 16, stats: { "99": 3, "120": 39 } }, // Bears D/ST
    { slotId: 17, stats: {} }, // Matt Prater
  ],
};

// 2019 week 15, club 4: ESPN's score is 115.50; the starters add up to 116.50 now. ESPN's game-day tally has no
// sack; the Eagles D/ST has one now (added after the game), worth 1 point for a D/ST.
const week15of2019: SideTally = {
  scoringPeriod: 15,
  clubId: 4,
  scoreByStat: { "93": 0, "95": 0, "99": 0, "53": 27 },
  starters: [
    { slotId: 4, stats: { "53": 13 } }, // Julio Jones
    { slotId: 2, stats: { "53": 2 } }, // Josh Jacobs
    { slotId: 4, stats: { "53": 4 } }, // Christian Kirk
    { slotId: 2, stats: {} }, // LeSean McCoy
    { slotId: 6, stats: { "53": 4 } }, // Jason Witten
    { slotId: 16, stats: { "99": 1, "120": 27 } }, // Eagles D/ST
    { slotId: 0, stats: {} }, // Jacoby Brissett
    { slotId: 17, stats: {} }, // Josh Lambo
    { slotId: 23, stats: { "53": 4 } }, // Zach Pascal
  ],
};

describe("explainGap", () => {
  it("explains 2021 week 14's +6.00: a blocked-kick return touchdown taken off after the game", () => {
    expect(explainGap(12475 - 11875, week14of2021, items)).toEqual({ ok: true, correctionCenti: 600, changes: [{ statId: 93, change: 1, pointsEach: 6 }] });
  });

  it("explains 2019 week 15's -1.00: a sack added to the D/ST after the game", () => {
    expect(explainGap(11550 - 11650, week15of2019, items)).toEqual({ ok: true, correctionCenti: -100, changes: [{ statId: 99, change: -1, pointsEach: 1 }] });
  });

  it("refuses a gap the stat changes don't account for exactly", () => {
    const r = explainGap(700, week14of2021, items);
    expect(r).toEqual({ ok: false, reason: "the stat changes come to +6.00, but the gap is +7.00" });
  });

  it("refuses a gap when ESPN's tally matches the starters", () => {
    const tally: SideTally = { ...week14of2021, scoreByStat: { ...week14of2021.scoreByStat, "93": 0 } };
    expect(explainGap(600, tally, items)).toEqual({ ok: false, reason: "ESPN's stat tally for the week matches the starters" });
  });

  it("refuses a change it can't price: no starter has the stat now and the starters' slots score it differently", () => {
    const tally: SideTally = { ...week15of2019, scoreByStat: { ...week15of2019.scoreByStat, "99": 1 }, starters: week15of2019.starters.map((s) => ({ ...s, stats: {} })) };
    expect(explainGap(100, tally, items)).toMatchObject({ ok: false, reason: expect.stringContaining("worth different points") });
  });

  it("refuses when the season has no scoring settings", () => {
    expect(explainGap(600, week14of2021, scoringItemsOf({}))).toMatchObject({ ok: false });
  });
});
