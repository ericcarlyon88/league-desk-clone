/**
 * Turns raw ESPN fantasy API responses into database rows. Pure functions, no I/O, so every rule here is tested.
 *
 * Nothing is guessed: a value ESPN does not send is stored as null (and the verifier then refuses the season),
 * never filled with a default that could be shown as fact.
 */
import { toCenti } from "@/lib/points";
import type { EspnTeamExtras } from "@/db/schema";
import type { SideTally } from "@/lib/import/stat-corrections";

type Obj = Record<string, unknown>;

const asObj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const optNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const reqNum = (v: unknown, what: string): number => {
  const n = optNum(v);
  if (n === null) throw new Error(`ESPN data is missing ${what}`);
  return n;
};
const optStr = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** ESPN lineup slot ids. */
export const SLOT_LABEL: Record<number, string> = {
  0: "QB",
  2: "RB",
  3: "RB/WR",
  4: "WR",
  5: "WR/TE",
  6: "TE",
  7: "OP",
  16: "D/ST",
  17: "K",
  20: "BE",
  21: "IR",
  23: "FLEX",
};
export const BENCH_SLOTS = new Set([20, 21]);

export const POSITION_LABEL: Record<number, string> = { 1: "QB", 2: "RB", 3: "WR", 4: "TE", 5: "K", 16: "D/ST" };

export type MemberRow = { espnMemberId: string; displayName: string };
export type DivisionRow = { id: number; name: string };
export type TeamRow = {
  clubId: number;
  name: string;
  abbrev: string | null;
  logoUrl: string | null;
  ownerMemberId: string | null;
  divisionId: number | null;
  espnWins: number | null;
  espnLosses: number | null;
  espnTies: number | null;
  espnPointsForCenti: number | null;
  espnPointsAgainstCenti: number | null;
  playoffSeed: number | null;
  finalRank: number | null;
  espnExtras: EspnTeamExtras | null;
};
export type MatchupRow = {
  espnMatchupId: number;
  matchupPeriod: number;
  homeClubId: number;
  awayClubId: number | null;
  homePointsCenti: number;
  awayPointsCenti: number;
  winner: "home" | "away" | "tie" | "undecided";
  isPlayoff: boolean;
  playoffTier: string | null;
  decidedByTiebreak: boolean;
};
export type PlayerRow = { id: number; fullName: string; position: string | null };
export type LineupRow = {
  scoringPeriod: number;
  clubId: number;
  playerId: number;
  slot: string;
  started: boolean;
  pointsCenti: number;
  projectedCenti: number | null;
};
export type DraftRow = { overallPick: number; round: number; roundPick: number; clubId: number; playerId: number; keeper: boolean; autoDrafted: boolean; bidAmount: number | null };
export type SeasonShape = {
  teamCount: number | null;
  regularSeasonWeeks: number | null;
  playoffTeams: number | null;
  lastScoredWeek: number | null;
  finalScoringPeriod: number | null;
};

/** Season-level views (mTeam, mSettings, mStandings, mMatchupScore, mDraftDetail) are often merged into one response. */
/** ESPN's own extra numbers for a team-season. A draft-day rank of 0 means ESPN gave none. */
export function teamExtras(o: Obj): EspnTeamExtras | null {
  const c = asObj(o.transactionCounter);
  const rank = optNum(o.draftDayProjectedRank);
  const counters = c
    ? {
        acquisitions: optNum(c.acquisitions) ?? 0,
        drops: optNum(c.drops) ?? 0,
        trades: optNum(c.trades) ?? 0,
        lineupMoves: optNum(c.moveToActive) ?? 0,
        irMoves: optNum(c.moveToIR) ?? 0,
        budgetSpent: optNum(c.acquisitionBudgetSpent) ?? 0,
      }
    : null;
  if (!counters && !rank) return null;
  return { draftProjectedRank: rank && rank > 0 ? rank : null, counters };
}

export function parseSeason(raw: unknown) {
  const r = asObj(raw);
  if (!r) throw new Error("ESPN response is not an object");
  const settings = asObj(r.settings) ?? {};
  const schedule = asObj(settings.scheduleSettings) ?? {};
  const status = asObj(r.status) ?? {};

  const shape: SeasonShape = {
    teamCount: optNum(settings.size),
    regularSeasonWeeks: optNum(schedule.matchupPeriodCount),
    playoffTeams: optNum(schedule.playoffTeamCount),
    lastScoredWeek: optNum(status.latestScoringPeriod),
    finalScoringPeriod: optNum(status.finalScoringPeriod),
  };

  const members: MemberRow[] = asArr(r.members).flatMap((m) => {
    const o = asObj(m);
    const id = optStr(o?.id);
    if (!o || !id) return [];
    const full = [optStr(o.firstName), optStr(o.lastName)].filter(Boolean).join(" ");
    return [{ espnMemberId: id, displayName: full || optStr(o.displayName) || id }];
  });

  const divisions: DivisionRow[] = asArr(schedule.divisions).flatMap((d) => {
    const o = asObj(d);
    const id = optNum(o?.id);
    const name = optStr(o?.name);
    return id === null || !name ? [] : [{ id, name }];
  });

  const teams: TeamRow[] = asArr(r.teams).map((t) => {
    const o = asObj(t) ?? {};
    const overall = asObj(asObj(o.record)?.overall) ?? {};
    const name =
      optStr(o.name) ?? ([optStr(o.location), optStr(o.nickname)].filter(Boolean).join(" ") || null);
    const clubId = reqNum(o.id, "a team id");
    const pf = optNum(overall.pointsFor);
    const pa = optNum(overall.pointsAgainst);
    return {
      clubId,
      name: name ?? `Team ${clubId}`,
      abbrev: optStr(o.abbrev),
      logoUrl: optStr(o.logo),
      ownerMemberId: optStr(o.primaryOwner) ?? optStr(asArr(o.owners)[0]),
      divisionId: optNum(o.divisionId),
      espnWins: optNum(overall.wins),
      espnLosses: optNum(overall.losses),
      espnTies: optNum(overall.ties),
      espnPointsForCenti: pf === null ? null : toCenti(pf),
      espnPointsAgainstCenti: pa === null ? null : toCenti(pa),
      playoffSeed: optNum(o.playoffSeed) || null,
      finalRank: optNum(o.rankCalculatedFinal) || optNum(o.rankFinal) || null,
      espnExtras: teamExtras(o),
    };
  });

  const matchups: MatchupRow[] = asArr(r.schedule).map((m) => {
    const o = asObj(m) ?? {};
    const home = asObj(o.home);
    const away = asObj(o.away);
    if (!home) throw new Error(`ESPN matchup ${String(o.id)} has no home team`);
    const tier = optStr(o.playoffTierType);
    const w = optStr(o.winner)?.toUpperCase();
    const homeCenti = toCenti(optNum(home.totalPoints) ?? 0);
    const awayCenti = away ? toCenti(optNum(away.totalPoints) ?? 0) : 0;
    return {
      espnMatchupId: reqNum(o.id, "a matchup id"),
      matchupPeriod: reqNum(o.matchupPeriodId, "a matchup period"),
      homeClubId: reqNum(home.teamId, "a home team id"),
      awayClubId: away ? reqNum(away.teamId, "an away team id") : null,
      homePointsCenti: homeCenti,
      awayPointsCenti: awayCenti,
      winner: w === "HOME" ? "home" : w === "AWAY" ? "away" : w === "TIE" ? "tie" : "undecided",
      isPlayoff: Boolean(tier && tier !== "NONE"),
      playoffTier: tier,
      decidedByTiebreak: Boolean(away) && homeCenti === awayCenti && (w === "HOME" || w === "AWAY"),
    };
  });

  const draft: DraftRow[] = asArr(asObj(r.draftDetail)?.picks).map((p) => {
    const o = asObj(p) ?? {};
    return {
      overallPick: reqNum(o.overallPickNumber, "a draft pick number"),
      round: reqNum(o.roundId, "a draft round"),
      roundPick: reqNum(o.roundPickNumber, "a pick in round"),
      clubId: reqNum(o.teamId, "a drafting team"),
      playerId: reqNum(o.playerId, "a drafted player"),
      keeper: o.keeper === true,
      autoDrafted: (optNum(o.autoDraftTypeId) ?? 0) > 0,
      bidAmount: optNum(o.bidAmount) || null,
    };
  });

  return { seasonId: optNum(r.seasonId), shape, members, divisions, teams, matchups, draft, settings };
}

/** One scoring period's box scores (view=mMatchup&view=mMatchupScore with scoringPeriodId). */
export type RosterSeen = { scoringPeriod: number; clubId: number; source: "week" | "matchup" };

/**
 * Reads the rosters of the games in `scoringPeriod`. ESPN sends `rosterForCurrentScoringPeriod` for 2018 on; older
 * seasons only have `rosterForMatchupPeriod`, which is used when the game covers this one week only (a two-week
 * playoff round's matchup roster can't be split by week, so it is left out and the verifier reports it).
 * `rosters` lists every roster ESPN sent, even an empty one (an abandoned team), so "no players" is told apart
 * from "no data".
 */
export function parseLineups(
  raw: unknown,
  scoringPeriod: number,
  periodsOf: (matchupPeriod: number) => number[] = (mp) => [mp],
): { lineups: LineupRow[]; players: PlayerRow[]; rosters: RosterSeen[]; tallies: SideTally[] } {
  const r = asObj(raw);
  if (!r) throw new Error("ESPN response is not an object");
  const lineups: LineupRow[] = [];
  const rosters: RosterSeen[] = [];
  const tallies: SideTally[] = [];
  const players = new Map<number, PlayerRow>();
  for (const m of asArr(r.schedule)) {
    const o = asObj(m) ?? {};
    const mp = optNum(o.matchupPeriodId);
    const weeks = mp === null ? [] : periodsOf(mp);
    if (!weeks.includes(scoringPeriod)) continue;
    for (const side of [asObj(o.home), asObj(o.away)]) {
      if (!side) continue;
      const weekRoster = asObj(side.rosterForCurrentScoringPeriod);
      const matchupRoster = weeks.length === 1 ? asObj(side.rosterForMatchupPeriod) : undefined;
      const roster = weekRoster ?? matchupRoster;
      if (!roster) continue;
      const clubId = reqNum(side.teamId, "a team id");
      rosters.push({ scoringPeriod, clubId, source: weekRoster ? "week" : "matchup" });
      // ESPN's stat tally for the side as it stood on game day (single-week games with a week roster only): what a
      // stat correction made after the game is checked against (see src/lib/import/stat-corrections.ts).
      const scoreByStat = asObj(asObj(side.cumulativeScore)?.scoreByStat);
      const tally: SideTally | null =
        weekRoster && weeks.length === 1 && scoreByStat
          ? {
              scoringPeriod,
              clubId,
              scoreByStat: Object.fromEntries(
                Object.entries(scoreByStat).flatMap(([k, v]) => {
                  const score = optNum(asObj(v)?.score);
                  return score === null ? [] : [[k, score] as const];
                }),
              ),
              starters: [],
            }
          : null;
      if (tally) tallies.push(tally);
      for (const e of asArr(roster.entries)) {
        const entry = asObj(e) ?? {};
        const pool = asObj(entry.playerPoolEntry) ?? {};
        const player = asObj(pool.player) ?? {};
        const playerId = optNum(pool.id) ?? optNum(entry.playerId) ?? reqNum(player.id, "a player id");
        const slotId = reqNum(entry.lineupSlotId, "a lineup slot");
        const stats = asArr(player.stats).map(asObj).filter((s): s is Obj => Boolean(s));
        const forPeriod = (source: number) =>
          stats.find((s) => s.statSourceId === source && s.scoringPeriodId === scoringPeriod && s.statSplitTypeId === 1) ??
          stats.find((s) => s.statSourceId === source && s.scoringPeriodId === scoringPeriod);
        const actual = optNum(forPeriod(0)?.appliedTotal) ?? optNum(pool.appliedStatTotal) ?? 0;
        const projected = optNum(forPeriod(1)?.appliedTotal);
        if (tally && !BENCH_SLOTS.has(slotId)) {
          const statsNow = asObj(forPeriod(0)?.stats) ?? {};
          tally.starters.push({ slotId, stats: Object.fromEntries(Object.entries(statsNow).filter((e): e is [string, number] => typeof e[1] === "number")) });
        }
        lineups.push({
          scoringPeriod,
          clubId,
          playerId,
          // Pre-2018 matchup rosters list starters only and report every slot as 0, so the slot is unknown.
          slot: weekRoster ? (SLOT_LABEL[slotId] ?? `SLOT${slotId}`) : "STARTER",
          started: weekRoster ? !BENCH_SLOTS.has(slotId) : true,
          pointsCenti: toCenti(actual),
          projectedCenti: projected === null ? null : toCenti(projected),
        });
        if (!players.has(playerId)) {
          const pos = optNum(player.defaultPositionId);
          players.set(playerId, {
            id: playerId,
            fullName: optStr(player.fullName) ?? `Player ${playerId}`,
            // ESPN gives team defenses negative ids (-16000 - pro team id).
            position: pos === null ? (playerId <= -16000 ? "D/ST" : null) : (POSITION_LABEL[pos] ?? null),
          });
        }
      }
    }
  }
  return { lineups, players: [...players.values()], rosters, tallies };
}
