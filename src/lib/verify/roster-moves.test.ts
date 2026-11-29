import { describe, expect, it } from "vitest";
import type { TxRow } from "@/lib/espn/transactions";
import { replayRosters } from "./roster-moves";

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
