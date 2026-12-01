import { describe, expect, it } from "vitest";
import { playerSeasons, positionRanks, totals, type PlayerLine, type SideKind } from "./players";

const line = (season: number, week: number, clubId: number, playerId: number, started: boolean, pts: number, proj: number | null = null): PlayerLine => ({
  season, week, clubId, playerId, slot: started ? "RB" : "BE", started, pointsCenti: pts, projectedCenti: proj,
});

// Club 1 plays every week; club 2's week-2 lineup is incomplete; week 15 is postseason; club 3 has a bye in week 15.
const kindOf: SideKind = (season, week, clubId) => {
  if (clubId === 2 && week === 2) return null;
  if (clubId === 3 && week === 15) return null;
  return week >= 15 ? "postseason" : "regular";
};

describe("playerSeasons", () => {
  const lines = [
    line(2020, 1, 1, 10, true, 2000, 1500),
    line(2020, 2, 1, 10, true, 500, 1500),
    line(2020, 3, 1, 10, false, 900),
    line(2020, 15, 1, 10, true, 3000),
    line(2020, 1, 2, 11, true, 1000),
    line(2020, 2, 2, 11, true, 9999), // incomplete side: never counted
    line(2016, 1, 1, 12, false, 700), // no bench data in 2016
    line(2016, 1, 1, 12, true, 800),
  ];
  const bench = new Set([2020]);

  it("counts started and bench weeks of countable regular-season sides", () => {
    const r = playerSeasons(lines, kindOf, { benchSeasons: bench, include: "regular" });
    const p10 = r.find((x) => x.playerId === 10)!;
    expect(p10).toMatchObject({ starts: 2, startedCenti: 2500, benchWeeks: 1, benchCenti: 900, bestCenti: 2000, bestWeek: 1, projectedStarts: 2, projectedCenti: 3000, actualWhenProjectedCenti: 2500 });
  });

  it("leaves out incomplete sides entirely", () => {
    const r = playerSeasons(lines, kindOf, { benchSeasons: bench, include: "all" });
    expect(r.find((x) => x.playerId === 11)!.startedCenti).toBe(1000);
  });

  it("splits regular season and postseason", () => {
    const post = playerSeasons(lines, kindOf, { benchSeasons: bench, include: "postseason" });
    expect(post).toHaveLength(1);
    expect(post[0]!.startedCenti).toBe(3000);
  });

  it("has no bench numbers for seasons without bench data", () => {
    const r = playerSeasons(lines, kindOf, { benchSeasons: bench, include: "all" });
    const p12 = r.find((x) => x.playerId === 12)!;
    expect(p12.benchCenti).toBeNull();
    expect(p12.startedCenti).toBe(800);
  });
});

describe("totals and ranks", () => {
  it("adds seasons and clubs together and keeps the best week", () => {
    const rows = playerSeasons(
      [line(2020, 1, 1, 10, true, 2000), line(2021, 1, 2, 10, true, 2500), line(2021, 2, 2, 10, true, 100)],
      () => "regular",
      { benchSeasons: new Set(), include: "all" },
    );
    const [t] = totals(rows);
    expect(t).toMatchObject({ seasons: [2020, 2021], starts: 3, startedCenti: 4600, bestCenti: 2500, best: { season: 2021, week: 1, clubId: 2 }, benchCenti: null });
    expect(t!.clubs).toHaveLength(2);
  });

  it("ranks within a position, ties shared, no rank without starts", () => {
    const r = positionRanks([
      { playerId: 1, position: "RB", startedCenti: 500, starts: 2 },
      { playerId: 2, position: "RB", startedCenti: 900, starts: 3 },
      { playerId: 3, position: "RB", startedCenti: 500, starts: 1 },
      { playerId: 4, position: "QB", startedCenti: 100, starts: 1 },
      { playerId: 5, position: "RB", startedCenti: 0, starts: 0 },
    ]);
    expect(r.get(2)).toEqual({ rank: 1, of: 3 });
    expect(r.get(1)!.rank).toBe(2);
    expect(r.get(3)!.rank).toBe(2);
    expect(r.get(4)).toEqual({ rank: 1, of: 1 });
    expect(r.has(5)).toBe(false);
  });
});
