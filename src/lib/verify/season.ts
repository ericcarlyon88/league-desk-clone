/**
 * Season verifier: proves the imported games add up to exactly what ESPN reports for each team.
 * A season is shown on the site, and used in articles, only after this passes with zero problems.
 */

export type VerifyTeam = {
  clubId: number;
  name: string;
  espnWins: number | null;
  espnLosses: number | null;
  espnTies: number | null;
  espnPointsForCenti: number | null;
  espnPointsAgainstCenti: number | null;
};

export type VerifyMatchup = {
  matchupPeriod: number;
  homeClubId: number;
  awayClubId: number | null;
  homePointsCenti: number;
  awayPointsCenti: number;
  winner: "home" | "away" | "tie" | "undecided";
  isPlayoff: boolean;
};

export type VerifyInput = {
  season: number;
  teams: VerifyTeam[];
  matchups: VerifyMatchup[];
  /** Regular-season periods that are final (all games decided). */
  regularSeasonWeeks: number;
};

export type Problem = { code: string; message: string; clubId?: number; matchupPeriod?: number };

export type ComputedRecord = { wins: number; losses: number; ties: number; pointsForCenti: number; pointsAgainstCenti: number };

export type VerifyResult = { ok: boolean; problems: Problem[]; computed: Record<number, ComputedRecord> };

export function verifySeason(input: VerifyInput): VerifyResult {
  const problems: Problem[] = [];
  const teamIds = new Set(input.teams.map((t) => t.clubId));
  const computed: Record<number, ComputedRecord> = {};
  for (const id of teamIds) computed[id] = { wins: 0, losses: 0, ties: 0, pointsForCenti: 0, pointsAgainstCenti: 0 };

  const seenPerPeriod = new Map<number, Set<number>>();
  for (const m of input.matchups) {
    const where = `period ${m.matchupPeriod}, club ${m.homeClubId} vs ${m.awayClubId ?? "bye"}`;
    for (const id of [m.homeClubId, m.awayClubId]) {
      if (id === null) continue;
      if (!teamIds.has(id)) problems.push({ code: "unknown-club", message: `${where}: club ${id} is not a team this season` });
      const seen = seenPerPeriod.get(m.matchupPeriod) ?? new Set<number>();
      if (seen.has(id)) problems.push({ code: "double-booked", message: `${where}: club ${id} plays twice in one period` });
      seen.add(id);
      seenPerPeriod.set(m.matchupPeriod, seen);
    }

    if (m.awayClubId !== null && m.winner !== "undecided") {
      const expected = m.homePointsCenti > m.awayPointsCenti ? "home" : m.homePointsCenti < m.awayPointsCenti ? "away" : "tie";
      // Level scores with a decided winner = ESPN's tiebreak rule; the importer flags those games.
      const tiebreak = expected === "tie" && (m.winner === "home" || m.winner === "away");
      if (expected !== m.winner && !tiebreak) {
        problems.push({ code: "winner-mismatch", message: `${where}: ESPN says ${m.winner} won but the scores say ${expected}` });
      }
    }

    if (m.isPlayoff || m.matchupPeriod > input.regularSeasonWeeks || m.awayClubId === null) continue;
    if (m.winner === "undecided") {
      problems.push({ code: "undecided", message: `${where}: regular-season game has no result` });
      continue;
    }
    const home = computed[m.homeClubId];
    const away = computed[m.awayClubId];
    if (!home || !away) continue;
    home.pointsForCenti += m.homePointsCenti;
    home.pointsAgainstCenti += m.awayPointsCenti;
    away.pointsForCenti += m.awayPointsCenti;
    away.pointsAgainstCenti += m.homePointsCenti;
    if (m.winner === "home") {
      home.wins++;
      away.losses++;
    } else if (m.winner === "away") {
      away.wins++;
      home.losses++;
    } else {
      home.ties++;
      away.ties++;
    }
  }

  for (const t of input.teams) {
    const c = computed[t.clubId];
    if (!c) continue;
    const checks: [string, number | null, number][] = [
      ["wins", t.espnWins, c.wins],
      ["losses", t.espnLosses, c.losses],
      ["ties", t.espnTies, c.ties],
      ["points for", t.espnPointsForCenti, c.pointsForCenti],
      ["points against", t.espnPointsAgainstCenti, c.pointsAgainstCenti],
    ];
    for (const [label, espn, ours] of checks) {
      if (espn === null) {
        problems.push({ code: "missing-espn-total", message: `${t.name}: ESPN ${label} is missing` });
      } else if (espn !== ours) {
        problems.push({ code: "total-mismatch", message: `${t.name}: ESPN ${label} is ${espn}, the games add up to ${ours}` });
      }
    }
  }

  return { ok: problems.length === 0, problems, computed };
}
