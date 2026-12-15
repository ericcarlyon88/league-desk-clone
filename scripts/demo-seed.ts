/**
 * npm run demo:seed -- <empty-folder> [week]
 *
 * `week` (default 12) is how far the season in progress has been played; 14 ends the regular season with the
 * bracket not yet started.
 *
 * Fills a NEW PGlite folder with a made-up SAMPLE league (10 "Sample" clubs, one finished season and one in
 * progress through week 12 of 14) so the front end can be designed and screenshot in a cloud session that can't
 * reach ESPN or the real database. Every name says "Sample"; nothing here is the league's history. It goes through
 * the real importer, so the usual checks still run. Never point this at a real database folder.
 */
import { existsSync, readdirSync } from "node:fs";
import { openDb } from "../src/db/client";
import { importSeason, type SeasonSource } from "../src/lib/import/season";

const target = process.argv[2];
if (!target) {
  console.error("Usage: npm run demo:seed -- <empty-folder>");
  process.exit(2);
}
if (existsSync(target) && readdirSync(target).length) {
  console.error(`${target} is not empty. Seed into a new folder.`);
  process.exit(2);
}

const NAMES = ["Sample Comets", "Sample Badgers", "Sample Ironclads", "Sample Pilots", "Sample Owls", "Sample Rangers", "Sample Foxes", "Sample Miners", "Sample Herons", "Sample Mavericks"];
const TEAMS = NAMES.length, REG = 14, PO_TEAMS = 6;

/** A small seeded random number generator, so the sample is the same every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

type G = { id: number; period: number; home: number; away: number; tier: string; hs: number[]; as: number[]; decided: boolean };

/** Round-robin pairings (circle method) for team ids 1..10. */
function pairings(week: number): [number, number][] {
  const ids = Array.from({ length: TEAMS }, (_, i) => i + 1);
  const fixed = ids[0]!, rest = ids.slice(1);
  const r = (week - 1) % (TEAMS - 1);
  const rot = [...rest.slice(r), ...rest.slice(0, r)];
  const line = [fixed, ...rot];
  const out: [number, number][] = [];
  for (let i = 0; i < TEAMS / 2; i++) out.push(week % 2 ? [line[i]!, line[TEAMS - 1 - i]!] : [line[TEAMS - 1 - i]!, line[i]!]);
  return out;
}

function makeGames(year: number, decidedThrough: number, final: boolean): G[] {
  const rand = rng(year);
  const strength = Array.from({ length: TEAMS }, () => 100 + rand() * 40);
  const starters = (team: number) => Array.from({ length: 9 }, () => Math.round((strength[team - 1]! / 9) * (0.4 + rand() * 1.2) * 4) / 4);
  const games: G[] = [];
  let id = 1;
  for (let w = 1; w <= REG; w++) {
    for (const [h, a] of pairings(w)) {
      const decided = w <= decidedThrough;
      games.push({ id: id++, period: w, home: h, away: a, tier: "NONE", hs: decided ? starters(h) : [], as: decided ? starters(a) : [], decided });
    }
  }
  if (final) games.push({ id: id++, period: REG + 1, home: 1, away: 2, tier: "WINNERS_BRACKET", hs: starters(1), as: starters(2), decided: true });
  return games;
}

const STARTER_SLOT = [0, 2, 2, 4, 4, 6, 23, 16, 17];
const STARTER_POS = [1, 2, 2, 3, 3, 4, 3, 16, 5];
const BENCH_POS = [2, 3, 3, 4, 1, 2];
const playerId = (team: number, i: number) => team * 1000 + i + 1;

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

function season(year: number, decidedThrough: number, final: boolean) {
  const games = makeGames(year, decidedThrough, final);
  const rec = (team: number) => {
    let wins = 0, losses = 0, ties = 0, pf = 0, pa = 0;
    for (const g of games.filter((x) => x.decided && x.tier === "NONE")) {
      const side = g.home === team ? "h" : g.away === team ? "a" : null;
      if (!side) continue;
      const us = sum(side === "h" ? g.hs : g.as), them = sum(side === "h" ? g.as : g.hs);
      pf += us; pa += them;
      if (us > them) wins++; else if (us < them) losses++; else ties++;
    }
    return { wins, losses, ties, pointsFor: Math.round(pf * 100) / 100, pointsAgainst: Math.round(pa * 100) / 100 };
  };
  const fin = games.find((g) => g.tier === "WINNERS_BRACKET");
  const champ = fin ? (sum(fin.hs) >= sum(fin.as) ? fin.home : fin.away) : 0;
  const rank = (team: number) => !fin ? 0 : team === champ ? 1 : team === (champ === fin.home ? fin.away : fin.home) ? 2 : team + 2 - (team > 2 ? 2 : 0);
  const last = fin ? REG + 1 : decidedThrough;
  const order = NAMES.map((_, i) => i + 1).sort((a, b) => rec(b).wins - rec(a).wins || rec(b).pointsFor - rec(a).pointsFor);
  const seed = (team: number) => order.indexOf(team) + 1;
  const json = {
    seasonId: year,
    status: { latestScoringPeriod: last, finalScoringPeriod: fin ? REG + 1 : REG },
    members: NAMES.map((_, i) => ({ id: `{S${i + 1}}`, firstName: "Sample", lastName: `Owner ${i + 1}` })),
    settings: {
      size: TEAMS,
      scheduleSettings: {
        matchupPeriodCount: REG,
        playoffTeamCount: PO_TEAMS,
        matchupPeriods: Object.fromEntries(Array.from({ length: fin ? REG + 1 : REG }, (_, i) => [String(i + 1), [i + 1]])),
        divisions: [{ id: 0, name: "East" }, { id: 1, name: "West" }],
      },
      rosterSettings: { lineupSlotCounts: { "0": 1, "2": 2, "4": 2, "6": 1, "23": 1, "16": 1, "17": 1, "20": 6 } },
    },
    teams: NAMES.map((name, i) => ({ id: i + 1, name, abbrev: `S${i + 1}`, primaryOwner: `{S${i + 1}}`, divisionId: i % 2, playoffSeed: seed(i + 1), rankCalculatedFinal: rank(i + 1), record: { overall: rec(i + 1) } })),
    schedule: games.map((g) => {
      const h = sum(g.hs), a = sum(g.as);
      return { id: g.id, matchupPeriodId: g.period, playoffTierType: g.tier, winner: !g.decided ? "UNDECIDED" : h > a ? "HOME" : h < a ? "AWAY" : "TIE", home: { teamId: g.home, totalPoints: h }, away: { teamId: g.away, totalPoints: a } };
    }),
    draftDetail: { picks: draftPicks() },
  };
  // Each team keeps the same 15 players all season: 9 starters (the scores above) and 6 on the bench.
  const brand = rng(year * 7);
  const period = (p: number) => {
    const roster = (team: number, pts: number[]) => ({
      teamId: team,
      rosterForCurrentScoringPeriod: {
        entries: [
          ...pts.map((v, i) => entry(team, i, STARTER_SLOT[i]!, STARTER_POS[i]!, v, p)),
          ...BENCH_POS.map((pos, i) => entry(team, 9 + i, 20, pos, Math.round(brand() * 24 * 4) / 4, p)),
        ],
      },
    });
    return { schedule: games.filter((g) => g.period === p && g.decided).map((g) => ({ id: g.id, matchupPeriodId: g.period, home: roster(g.home, g.hs), away: roster(g.away, g.as) })) };
  };
  const entry = (team: number, i: number, slot: number, pos: number, v: number, p: number) => ({
    lineupSlotId: slot,
    playerPoolEntry: {
      id: playerId(team, i),
      player: {
        fullName: `Sample Player ${team}-${i + 1}`,
        defaultPositionId: pos,
        stats: [
          { statSourceId: 0, scoringPeriodId: p, statSplitTypeId: 1, appliedTotal: v },
          { statSourceId: 1, scoringPeriodId: p, statSplitTypeId: 1, appliedTotal: Math.round((v * 0.7 + brand() * 8) * 100) / 100 },
        ],
      },
    },
  });
  /** A 15-round snake draft where each team takes its own 15 players; a few picks are autodrafted. */
  function draftPicks() {
    const picks: Record<string, number | boolean>[] = [];
    let overall = 1;
    for (let round = 1; round <= 15; round++) {
      const order = Array.from({ length: TEAMS }, (_, i) => i + 1);
      if (round % 2 === 0) order.reverse();
      order.forEach((team, k) => {
        picks.push({ overallPickNumber: overall, roundId: round, roundPickNumber: k + 1, teamId: team, playerId: playerId(team, (round - 1 + team) % 15), autoDraftTypeId: (overall * 7) % 23 === 0 ? 1 : 0, keeper: false });
        overall++;
      });
    }
    return picks;
  }
  return { json, period };
}

const through = Math.min(REG, Math.max(1, Number(process.argv[3] ?? 12) || 12));
const years: [number, number, boolean][] = [[2025, REG, true], [2026, through, false]];
const built = new Map(years.map(([y, d, f]) => [y, season(y, d, f)]));
const source: SeasonSource = {
  season: async (y) => ({ json: built.get(y)!.json }),
  period: async (y, p) => ({ json: built.get(y)!.period(p) }),
};
const open = await openDb({ url: "", dir: target });
for (const [y] of years) {
  const r = await importSeason(open.db, source, y);
  console.log(`${y}: ${JSON.stringify(r).slice(0, 200)}`);
}
await open.close();
console.log(`Sample league written to ${target}. Run the site with DATABASE_DIR=${target}.`);
