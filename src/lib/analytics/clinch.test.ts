import { describe, expect, it } from "vitest";
import { clinchStatus, type ClinchInput } from "./clinch";
import { seedOrder } from "./playoff-odds";

const base = (wins: Record<number, number>, div: Record<number, number | null>, remaining: [number, number][], playoffTeams = 2, byes = 0): ClinchInput => ({
  clubs: Object.keys(wins).map(Number),
  wins: new Map(Object.entries(wins).map(([k, v]) => [Number(k), v])),
  divisionOf: new Map(Object.entries(div).map(([k, v]) => [Number(k), v])),
  remaining: remaining.map(([h, a]) => ({ homeClubId: h, awayClubId: a })),
  playoffTeams,
  byes,
});
const by = (r: ReturnType<typeof clinchStatus>) => new Map(r.map((x) => [x.clubId, x]));

describe("clinched and eliminated", () => {
  it("clinches only when no combination of results (ties included) can catch the team", () => {
    // No divisions, 2 spots, one game left between 3 and 4.
    // 3 can reach 6 at most, below 2's 7: 1 and 2 are in whatever happens.
    const r = by(clinchStatus(base({ 1: 8, 2: 7, 3: 5, 4: 3 }, { 1: null, 2: null, 3: null, 4: null }, [[3, 4]])));
    expect(r.get(1)!.playoffs).toBe("clinched");
    expect(r.get(2)!.playoffs).toBe("clinched");
    expect(r.get(3)!.playoffs).toBe("eliminated");
  });

  it("a tie on record counts against the team being proven", () => {
    // 2 has 6; 3 can reach 6 by winning. Future points decide that tie, so 2 has NOT clinched.
    const r = by(clinchStatus(base({ 1: 8, 2: 6, 3: 5, 4: 3 }, { 1: null, 2: null, 3: null, 4: null }, [[3, 4], [2, 1]])));
    expect(r.get(2)!.playoffs).toBeNull();
    expect(r.get(4)!.playoffs).toBe("eliminated");
  });

  it("a division winner gets in even with a worse record", () => {
    // Division B's best is 4, far below A's teams; B's winner still takes a spot, so A's third team is out.
    const r = by(clinchStatus(base({ 1: 9, 2: 8, 3: 7, 4: 4, 5: 2 }, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 }, [], 2)));
    expect(r.get(4)!.playoffs).toBe("clinched");
    expect(r.get(4)!.division).toBe(true);
    expect(r.get(2)!.playoffs).toBe("eliminated");
    expect(r.get(1)!.playoffs).toBe("clinched");
  });

  it("is never wrong with many games left (cautious bound)", () => {
    const wins: Record<number, number> = { 1: 10, 2: 2, 3: 2, 4: 2, 5: 0 };
    const games: [number, number][] = Array.from({ length: 14 }, (_, i) => [2 + (i % 3), 2 + ((i + 1) % 3)] as [number, number]);
    const r = by(clinchStatus(base(wins, { 1: null, 2: null, 3: null, 4: null, 5: null }, games, 1)));
    // 2, 3 and 4 play ~9 more games each, so they could still pass 1: no clinch is claimed for 1.
    expect(r.get(1)!.playoffs).toBeNull();
    // 5 has no games left and is 10 behind with one spot: out.
    expect(r.get(5)!.playoffs).toBe("eliminated");
  });

  it("ESPN seeding: division winners first, then record and points", () => {
    const wins = new Map([[1, 9], [2, 8], [3, 4], [4, 3]]);
    const pf = new Map([[1, 1], [2, 1], [3, 1], [4, 1]]);
    expect(seedOrder([1, 2, 3, 4], wins, pf, new Map([[1, 0], [2, 0], [3, 1], [4, 1]]))).toEqual([1, 3, 2, 4]);
    expect(seedOrder([1, 2, 3, 4], wins, pf)).toEqual([1, 2, 3, 4]);
  });
});
