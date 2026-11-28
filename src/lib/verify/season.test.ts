import { describe, expect, it } from "vitest";
import { verifySeason, type VerifyInput } from "./season";

function base(): VerifyInput {
  return {
    season: 2025,
    regularSeasonWeeks: 1,
    teams: [
      { clubId: 1, name: "A", espnWins: 1, espnLosses: 0, espnTies: 0, espnPointsForCenti: 12000, espnPointsAgainstCenti: 10050 },
      { clubId: 2, name: "B", espnWins: 0, espnLosses: 1, espnTies: 0, espnPointsForCenti: 10050, espnPointsAgainstCenti: 12000 },
    ],
    matchups: [
      { matchupPeriod: 1, homeClubId: 1, awayClubId: 2, homePointsCenti: 12000, awayPointsCenti: 10050, winner: "home", isPlayoff: false },
      { matchupPeriod: 2, homeClubId: 1, awayClubId: 2, homePointsCenti: 9000, awayPointsCenti: 9500, winner: "away", isPlayoff: true },
    ],
  };
}

describe("verifySeason", () => {
  it("passes when games match ESPN totals (playoffs excluded)", () => {
    const r = verifySeason(base());
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("catches a total that is off by one hundredth", () => {
    const input = base();
    input.teams[0]!.espnPointsForCenti = 12001;
    const r = verifySeason(input);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.code)).toContain("total-mismatch");
  });
  it("catches a winner that disagrees with the scores", () => {
    const input = base();
    input.matchups[0]!.winner = "away";
    expect(verifySeason(input).problems.map((p) => p.code)).toContain("winner-mismatch");
  });
  it("catches a club playing twice in one period and unknown clubs", () => {
    const input = base();
    input.matchups.push({ matchupPeriod: 1, homeClubId: 1, awayClubId: 3, homePointsCenti: 1, awayPointsCenti: 0, winner: "home", isPlayoff: false });
    const codes = verifySeason(input).problems.map((p) => p.code);
    expect(codes).toContain("double-booked");
    expect(codes).toContain("unknown-club");
  });
  it("flags missing ESPN totals instead of trusting them", () => {
    const input = base();
    input.teams[1]!.espnWins = null;
    expect(verifySeason(input).problems.map((p) => p.code)).toContain("missing-espn-total");
  });
});
