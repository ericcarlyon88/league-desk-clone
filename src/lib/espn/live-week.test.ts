import { describe, expect, it } from "vitest";
import { isHurt, parseFreeAgents, parseLiveRosters } from "./live-week";

const player = (id: number, pos: number, proj: number, injury = "ACTIVE") => ({
  id, fullName: `Player ${id}`, defaultPositionId: pos, injuryStatus: injury,
  stats: [{ statSourceId: 0, scoringPeriodId: 12, appliedTotal: 3 }, { statSourceId: 1, scoringPeriodId: 12, appliedTotal: proj }, { statSourceId: 1, scoringPeriodId: 11, appliedTotal: 99 }],
  ownership: { percentOwned: 55.5 },
});

describe("live week", () => {
  it("reads rosters: starters, injuries, this week's projection, how each player was acquired", () => {
    const raw = { teams: [{ id: 7, roster: { entries: [
      { playerId: 1, lineupSlotId: 0, acquisitionType: "DRAFT", playerPoolEntry: { player: player(1, 1, 18.42) } },
      { playerId: 2, lineupSlotId: 2, acquisitionType: "ADD", playerPoolEntry: { player: player(2, 2, 10.1, "OUT") } },
      { playerId: 3, lineupSlotId: 20, acquisitionType: "TRADE", playerPoolEntry: { player: player(3, 3, 30) } },
    ] } }] };
    const r = parseLiveRosters(raw, 2026, 12);
    const t = r.teams[0]!;
    expect(t.clubId).toBe(7);
    expect(t.projCenti).toBe(1842 + 1010); // starters only, this week only
    expect(t.players.map((p) => [p.slot, p.started, p.acquired])).toEqual([["QB", true, "draft"], ["RB", true, "add"], ["BE", false, "trade"]]);
    expect(t.players[1]!.injury).toBe("OUT");
    expect(isHurt("OUT")).toBe(true);
    expect(isHurt("ACTIVE")).toBe(false);
  });

  it("reads free agents with projection and ownership", () => {
    const f = parseFreeAgents({ players: [{ status: "WAIVERS", player: player(9, 4, 7.5, "QUESTIONABLE") }] }, 2026, 12);
    expect(f.players[0]).toEqual({ playerId: 9, name: "Player 9", position: "TE", projCenti: 750, ownedPct: 55.5, injury: "QUESTIONABLE", status: "waivers" });
  });
});
