import { describe, expect, it } from "vitest";
import type { TxRow } from "@/lib/espn/transactions";
import { inferTrades, replayRosters, rosterCheck } from "./roster-moves";

const move = (id: string, period: number, items: TxRow["items"], type: TxRow["type"] = "free-agent"): TxRow => ({
  id, scoringPeriod: period, type, clubId: null, processedAt: new Date(1_700_000_000_000 + period * 1000), bidAmount: null, items,
});
const draft = [{ clubId: 1, playerId: 10 }, { clubId: 1, playerId: 11 }, { clubId: 2, playerId: 20 }];

describe("roster replay", () => {
  const rows = [
    move("a", 2, [{ playerId: 12, action: "add", fromClubId: null, toClubId: 1 }, { playerId: 11, action: "drop", fromClubId: 1, toClubId: null }]),
    move("t", 3, [{ playerId: 10, action: "trade", fromClubId: 1, toClubId: 2 }, { playerId: 20, action: "trade", fromClubId: 2, toClubId: 1 }], "trade"),
  ];

  it("matches every week when each roster change has its move", () => {
    const rosters = [
      { clubId: 1, scoringPeriod: 1, players: [10, 11] },
      { clubId: 1, scoringPeriod: 2, players: [10, 12] },
      { clubId: 1, scoringPeriod: 3, players: [20, 12] },
      { clubId: 2, scoringPeriod: 3, players: [10] },
    ];
    const r = replayRosters(draft, rosters, rows, 0);
    expect(r).toEqual({ checked: 4, matched: 4, mismatches: [] });
    // The same data under the other timing rule does not fit.
    expect(replayRosters(draft, rosters, rows, 1).matched).toBeLessThan(4);
  });

  it("names a roster change no move explains, and a move no roster shows", () => {
    const rosters = [{ clubId: 1, scoringPeriod: 2, players: [10, 11, 99] }];
    const r = replayRosters(draft, rosters, rows, 0);
    expect(r.matched).toBe(0);
    expect(r.mismatches[0]).toMatchObject({ clubId: 1, scoringPeriod: 2, unexplainedIn: [11, 99], unexplainedOut: [12] });
  });
});

describe("trades read from the rosters", () => {
  // ESPN 2023 week 11: club 15 sent 2976212 to club 11 for 4035687 and 4241474, and dropped 4240021.
  const draft2023 = [
    { clubId: 11, playerId: 4035687 }, { clubId: 11, playerId: 4241474 }, { clubId: 11, playerId: 1 },
    { clubId: 15, playerId: 2976212 }, { clubId: 15, playerId: 4240021 }, { clubId: 15, playerId: 2 },
  ];
  const rosters = [
    { clubId: 11, scoringPeriod: 10, players: [4035687, 4241474, 1] },
    { clubId: 15, scoringPeriod: 10, players: [2976212, 4240021, 2] },
    { clubId: 11, scoringPeriod: 11, players: [2976212, 1] },
    { clubId: 15, scoringPeriod: 11, players: [4035687, 4241474, 2] },
  ];
  const marker = { clubId: 15, scoringPeriod: 11, at: 1_700_000_000_000 };

  it("fills in the players, then every week matches", () => {
    const first = replayRosters(draft2023, rosters, [], 0);
    expect(first.matched).toBe(2);
    const trades = inferTrades(first, [marker], 2023);
    expect(trades.map((t) => t.type)).toEqual(["drop", "trade"]);
    expect(trades[0]!.items).toEqual([{ playerId: 4240021, action: "drop", fromClubId: 15, toClubId: null }]);
    expect(trades[1]!.items).toEqual([
      { playerId: 2976212, action: "trade", fromClubId: 15, toClubId: 11 },
      { playerId: 4035687, action: "trade", fromClubId: 11, toClubId: 15 },
      { playerId: 4241474, action: "trade", fromClubId: 11, toClubId: 15 },
    ]);
    const again = replayRosters(draft2023, rosters, trades, 0);
    expect(again.mismatches).toEqual([]);
    const check = rosterCheck({ status: "differs", count: 1, differences: ["club 11: ESPN counts 0 trades, imported 1"] }, again, trades);
    expect(check.status).toBe("matches");
    expect(check.notes?.[0]).toContain("drop read from the rosters");
    expect(check.notes?.[1]).toContain("trade read from the rosters");
    expect(check.notes?.[2]).toBe("ESPN's counter: club 11: ESPN counts 0 trades, imported 1");
  });

  it("is not used without an ESPN trade row near that week", () => {
    const first = replayRosters(draft2023, rosters, [], 0);
    expect(inferTrades(first, [], 2023)).toEqual([]);
    expect(inferTrades(first, [{ ...marker, scoringPeriod: 5 }], 2023)).toEqual([]);
    const check = rosterCheck({ status: "matches", count: 0, differences: [] }, first, []);
    expect(check.status).toBe("differs");
  });
});
