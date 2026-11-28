import { describe, expect, it } from "vitest";
import { careers, type SeasonTeamRef } from "./careers";
import type { Game } from "./types";

const g = (season: number, week: number, home: number, away: number, hp: number, ap: number, extra: Partial<Game> = {}): Game => ({
  season, matchupPeriod: week, homeClubId: home, awayClubId: away, homePointsCenti: hp, awayPointsCenti: ap,
  winner: hp > ap ? "home" : hp < ap ? "away" : "tie", isPlayoff: false, playoffTier: null, decidedByTiebreak: false,
  homeLineupComplete: null, awayLineupComplete: null, ...extra,
});
const t = (season: number, clubId: number, ownerId: number, seed: number, champ: number | null): SeasonTeamRef => ({
  season, clubId, ownerId, regularWeeks: 1, playoffSeed: seed, playoffTeams: 1, championClubId: champ,
});

describe("careers", () => {
  // Owner 10 has club 1 in 2020 and club 5 in 2021 (a new club id); owner 20 keeps club 2.
  const teams = [t(2020, 1, 10, 1, 1), t(2020, 2, 20, 2, 1), t(2021, 5, 10, 2, 2), t(2021, 2, 20, 1, 2)];
  const games = [
    g(2020, 1, 1, 2, 10000, 9000),
    g(2020, 2, 1, 2, 8000, 7000, { isPlayoff: true, playoffTier: "WINNERS_BRACKET" }),
    g(2021, 1, 5, 2, 5000, 6000),
    g(2021, 2, 5, 2, 1000, 2000, { isPlayoff: true, playoffTier: "LOSERS_CONSOLATION_LADDER" }),
  ];
  const r = careers(teams, games);
  const c = Object.fromEntries(r.careers.map((x) => [x.ownerId, x]));

  it("follows an owner across club ids", () => {
    expect(c[10]).toMatchObject({ seasons: [2020, 2021], titles: [2020], playoffAppearances: [2020] });
    expect(c[10]!.regular).toMatchObject({ wins: 1, losses: 1, pointsForCenti: 15000, pointsAgainstCenti: 15000 });
  });

  it("keeps title-bracket playoffs apart and leaves consolation games out", () => {
    expect(c[10]!.playoffs).toMatchObject({ wins: 1, losses: 0, pointsForCenti: 8000 });
    expect(c[20]!.playoffs).toMatchObject({ wins: 0, losses: 1 });
  });

  it("builds head-to-head both ways", () => {
    const h = r.h2h.find((x) => x.ownerId === 20 && x.opponentId === 10)!;
    expect(h.regular).toMatchObject({ wins: 1, losses: 1 });
    expect(h.playoffs).toMatchObject({ wins: 0, losses: 1 });
  });
});
