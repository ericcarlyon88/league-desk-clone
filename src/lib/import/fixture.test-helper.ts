/** A tiny, self-consistent ESPN-shaped league for tests: 4 teams, 2 regular weeks, a 1-week final. */
type Game = { id: number; period: number; home: number; away: number; tier: string; homeStarters: number[]; awayStarters: number[] };

const GAMES: Game[] = [
  { id: 1, period: 1, home: 1, away: 2, tier: "NONE", homeStarters: [50.25, 40.5], awayStarters: [30, 20.75] },
  { id: 2, period: 1, home: 3, away: 4, tier: "NONE", homeStarters: [10, 10], awayStarters: [12.34, 8.66] },
  { id: 3, period: 2, home: 1, away: 3, tier: "NONE", homeStarters: [44.44, 0], awayStarters: [22.22, 22.22] },
  { id: 4, period: 2, home: 2, away: 4, tier: "NONE", homeStarters: [33.3, 33.3], awayStarters: [-2, 70] },
  { id: 5, period: 3, home: 1, away: 4, tier: "WINNERS_BRACKET", homeStarters: [60, 1.5], awayStarters: [60, 1.25] },
  { id: 6, period: 3, home: 2, away: 3, tier: "LOSERS_CONSOLATION_LADDER", homeStarters: [5, 5], awayStarters: [6, 6] },
];

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

function record(team: number) {
  let wins = 0, losses = 0, ties = 0, pf = 0, pa = 0;
  for (const g of GAMES.filter((g) => g.tier === "NONE")) {
    const side = g.home === team ? "home" : g.away === team ? "away" : null;
    if (!side) continue;
    const us = sum(side === "home" ? g.homeStarters : g.awayStarters);
    const them = sum(side === "home" ? g.awayStarters : g.homeStarters);
    pf += us; pa += them;
    if (us > them) wins++; else if (us < them) losses++; else ties++;
  }
  return { wins, losses, ties, pointsFor: pf + 1e-12, pointsAgainst: pa };
}

export function fakeSeason(year = 2025) {
  return {
    seasonId: year,
    status: { latestScoringPeriod: 3, finalScoringPeriod: 3 },
    members: [1, 2, 3, 4].map((n) => ({ id: `{M${n}}`, firstName: `Owner`, lastName: `${n}` })),
    settings: {
      size: 4,
      scheduleSettings: {
        matchupPeriodCount: 2,
        playoffTeamCount: 2,
        matchupPeriods: { "1": [1], "2": [2], "3": [3] },
        divisions: [{ id: 0, name: "East" }, { id: 1, name: "West" }],
      },
    },
    teams: [1, 2, 3, 4].map((n) => ({
      id: n, name: `Club ${n}`, abbrev: `C${n}`, primaryOwner: `{M${n}}`, divisionId: n % 2,
      playoffSeed: n, rankCalculatedFinal: n, record: { overall: record(n) },
    })),
    schedule: GAMES.map((g) => {
      const h = sum(g.homeStarters), a = sum(g.awayStarters);
      return {
        id: g.id, matchupPeriodId: g.period, playoffTierType: g.tier,
        winner: h > a ? "HOME" : h < a ? "AWAY" : "TIE",
        home: { teamId: g.home, totalPoints: h }, away: { teamId: g.away, totalPoints: a },
      };
    }),
    draftDetail: { picks: [{ overallPickNumber: 1, roundId: 1, roundPickNumber: 1, teamId: 1, playerId: 9001, keeper: false }] },
  };
}

export function fakePeriod(period: number) {
  let nextPlayer = period * 100;
  const roster = (team: number, starters: number[]) => ({
    teamId: team,
    rosterForCurrentScoringPeriod: {
      entries: [
        ...starters.map((pts) => ({
          lineupSlotId: 2,
          playerPoolEntry: { id: team * 1000 + nextPlayer++, player: { fullName: `P${nextPlayer}`, defaultPositionId: 2, stats: [{ statSourceId: 0, scoringPeriodId: period, statSplitTypeId: 1, appliedTotal: pts }] } },
        })),
        { lineupSlotId: 20, playerPoolEntry: { id: team * 1000 + nextPlayer++, player: { fullName: "Bench Guy", defaultPositionId: 3, stats: [{ statSourceId: 0, scoringPeriodId: period, appliedTotal: 99 }] } } },
      ],
    },
  });
  return { schedule: GAMES.filter((g) => g.period === period).map((g) => ({ id: g.id, matchupPeriodId: g.period, home: roster(g.home, g.homeStarters), away: roster(g.away, g.awayStarters) })) };
}
