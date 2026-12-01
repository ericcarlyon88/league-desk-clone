import { describe, expect, it } from "vitest";
import { AFTER_MIN, BEFORE_MIN, gameWindows, parseProSchedule, type Kickoff } from "./game-windows";

// Times in UTC; comments give US Central.
const k = (gameId: number, iso: string, period = 13, tbd = false): Kickoff => ({ gameId, period, at: new Date(iso), tbd });

describe("parseProSchedule", () => {
  it("lists each game once, from either team, for the asked periods", () => {
    const raw = {
      settings: {
        proTeams: [
          { id: 1, proGamesByScoringPeriod: { "13": [{ id: 9, date: 1796346900000, startTimeTBD: false }], "14": [{ id: 10, date: 1796900000000 }] } },
          { id: 2, proGamesByScoringPeriod: { "13": [{ id: 9, date: 1796346900000, startTimeTBD: false }] } },
          { id: 3, proGamesByScoringPeriod: { "13": [{ id: 11, date: 1796346000000, startTimeTBD: true }] } },
        ],
      },
    };
    const out = parseProSchedule(raw, [13]);
    expect(out.map((x) => x.gameId)).toEqual([11, 9]);
    expect(out.find((x) => x.gameId === 11)!.tbd).toBe(true);
  });
  it("copes with an empty or odd response", () => {
    expect(parseProSchedule(null, [1])).toEqual([]);
    expect(parseProSchedule({ settings: {} }, [1])).toEqual([]);
  });
});

describe("gameWindows", () => {
  const week = [
    k(1, "2026-12-04T01:15:00Z"), // Thu 7:15 PM
    k(2, "2026-12-06T18:00:00Z"), // Sun 12:00
    k(3, "2026-12-06T18:00:00Z"),
    k(4, "2026-12-06T21:05:00Z"), // Sun 3:05
    k(5, "2026-12-06T21:25:00Z"), // Sun 3:25
    k(6, "2026-12-07T01:20:00Z"), // Sun 7:20 PM
    k(7, "2026-12-08T01:15:00Z"), // Mon 7:15 PM
    k(8, "2026-12-08T02:15:00Z"), // Mon 8:15 PM (doubleheader)
  ];

  it("makes one set per slate: Thursday, Sunday early, Sunday late, Sunday night, Monday", () => {
    const w = gameWindows(week);
    expect(w.map((x) => x.games)).toEqual([1, 2, 2, 1, 2]);
    expect(w.map((x) => x.lastOfPeriod)).toEqual([false, false, false, false, true]);
  });

  it("refreshes before the first kickoff and after the last one of each set", () => {
    const late = gameWindows(week)[2]!;
    expect(late.before.toISOString()).toBe(new Date(Date.parse("2026-12-06T21:05:00Z") - BEFORE_MIN * 60_000).toISOString());
    expect(late.after.toISOString()).toBe(new Date(Date.parse("2026-12-06T21:25:00Z") + AFTER_MIN * 60_000).toISOString());
  });

  it("handles any day: a Christmas Friday tripleheader is three sets", () => {
    const xmas = [k(1, "2026-12-25T18:00:00Z", 16), k(2, "2026-12-25T21:30:00Z", 16), k(3, "2026-12-26T01:15:00Z", 16)];
    expect(gameWindows(xmas)).toHaveLength(3);
  });

  it("skips kickoffs not set yet, and doesn't call the week finished while one is pending", () => {
    const w = gameWindows([k(1, "2026-12-27T08:01:00Z", 16, true), k(2, "2026-12-27T18:00:00Z", 16)]);
    expect(w).toHaveLength(1);
    expect(w[0]!.lastOfPeriod).toBe(false);
  });

  it("keeps periods apart", () => {
    const w = gameWindows([k(1, "2026-12-08T01:15:00Z", 13), k(2, "2026-12-11T01:15:00Z", 14)]);
    expect(w.map((x) => [x.period, x.lastOfPeriod])).toEqual([[13, true], [14, true]]);
  });
});
