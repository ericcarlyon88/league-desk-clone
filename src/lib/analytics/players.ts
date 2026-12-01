/**
 * Player analytics: what each player did for the league's teams, from verified lineups.
 *
 * A player's week counts only when the side he was on is "countable": it played a verified game that week (not a
 * bye) and its lineup is complete. Sides with an incomplete lineup (ESPN's history dropped a player) are left out
 * entirely, so no total ever includes a number ESPN can't back up. Bench points are used only for seasons where ESPN
 * kept the bench (`benchSeasons`).
 */

export type PlayerLine = {
  season: number;
  week: number;
  clubId: number;
  playerId: number;
  slot: string;
  started: boolean;
  pointsCenti: number;
  projectedCenti: number | null;
};

export type GameKind = "regular" | "postseason";
/** What a side's week is: a countable regular-season or postseason game, or not countable (null). */
export type SideKind = (season: number, week: number, clubId: number) => GameKind | null;

export type PlayerSeason = {
  playerId: number;
  season: number;
  clubId: number;
  starts: number;
  startedCenti: number;
  /** Weeks on the bench, and their points; null when the season has no bench data. */
  benchWeeks: number | null;
  benchCenti: number | null;
  /** Best started week. */
  bestCenti: number | null;
  bestWeek: number | null;
  /** Projections for started weeks that had one. */
  projectedStarts: number;
  projectedCenti: number;
  actualWhenProjectedCenti: number;
};

/** One row per (player, season, club), from the countable weeks of the chosen kind. */
export function playerSeasons(lines: PlayerLine[], kindOf: SideKind, opts: { benchSeasons: Set<number>; include: GameKind | "all" }): PlayerSeason[] {
  const out = new Map<string, PlayerSeason>();
  for (const l of lines) {
    const k = kindOf(l.season, l.week, l.clubId);
    if (!k || (opts.include !== "all" && k !== opts.include)) continue;
    const bench = opts.benchSeasons.has(l.season);
    if (!l.started && !bench) continue;
    const key = `${l.playerId}:${l.season}:${l.clubId}`;
    let r = out.get(key);
    if (!r) {
      r = { playerId: l.playerId, season: l.season, clubId: l.clubId, starts: 0, startedCenti: 0, benchWeeks: bench ? 0 : null, benchCenti: bench ? 0 : null, bestCenti: null, bestWeek: null, projectedStarts: 0, projectedCenti: 0, actualWhenProjectedCenti: 0 };
      out.set(key, r);
    }
    if (l.started) {
      r.starts++;
      r.startedCenti += l.pointsCenti;
      if (r.bestCenti === null || l.pointsCenti > r.bestCenti) {
        r.bestCenti = l.pointsCenti;
        r.bestWeek = l.week;
      }
      if (l.projectedCenti !== null) {
        r.projectedStarts++;
        r.projectedCenti += l.projectedCenti;
        r.actualWhenProjectedCenti += l.pointsCenti;
      }
    } else {
      r.benchWeeks!++;
      r.benchCenti! += l.pointsCenti;
    }
  }
  return [...out.values()];
}

export type PlayerTotal = {
  playerId: number;
  seasons: number[];
  clubs: { season: number; clubId: number }[];
  starts: number;
  startedCenti: number;
  /** Null when none of the counted seasons has bench data. */
  benchWeeks: number | null;
  benchCenti: number | null;
  bestCenti: number | null;
  best: { season: number; week: number; clubId: number } | null;
  projectedStarts: number;
  projectedCenti: number;
  actualWhenProjectedCenti: number;
};

/** Add up player-season rows into one total per player. */
export function totals(rows: PlayerSeason[]): PlayerTotal[] {
  const m = new Map<number, PlayerTotal>();
  for (const r of rows) {
    let t = m.get(r.playerId);
    if (!t) {
      t = { playerId: r.playerId, seasons: [], clubs: [], starts: 0, startedCenti: 0, benchWeeks: null, benchCenti: null, bestCenti: null, best: null, projectedStarts: 0, projectedCenti: 0, actualWhenProjectedCenti: 0 };
      m.set(r.playerId, t);
    }
    if (!t.seasons.includes(r.season)) t.seasons.push(r.season);
    t.clubs.push({ season: r.season, clubId: r.clubId });
    t.starts += r.starts;
    t.startedCenti += r.startedCenti;
    if (r.benchWeeks !== null) {
      t.benchWeeks = (t.benchWeeks ?? 0) + r.benchWeeks;
      t.benchCenti = (t.benchCenti ?? 0) + r.benchCenti!;
    }
    if (r.bestCenti !== null && (t.bestCenti === null || r.bestCenti > t.bestCenti)) {
      t.bestCenti = r.bestCenti;
      t.best = { season: r.season, week: r.bestWeek!, clubId: r.clubId };
    }
    t.projectedStarts += r.projectedStarts;
    t.projectedCenti += r.projectedCenti;
    t.actualWhenProjectedCenti += r.actualWhenProjectedCenti;
  }
  for (const t of m.values()) t.seasons.sort((a, b) => a - b);
  return [...m.values()];
}

/** Rank within each position by started points (1 = most); players with no starts get no rank. Ties share a rank. */
export function positionRanks(items: { playerId: number; position: string | null; startedCenti: number; starts: number }[]): Map<number, { rank: number; of: number }> {
  const out = new Map<number, { rank: number; of: number }>();
  const byPos = new Map<string, typeof items>();
  for (const i of items) {
    if (!i.starts || !i.position) continue;
    byPos.set(i.position, [...(byPos.get(i.position) ?? []), i]);
  }
  for (const list of byPos.values()) {
    list.sort((a, b) => b.startedCenti - a.startedCenti);
    list.forEach((x, idx) => {
      const rank = idx > 0 && list[idx - 1]!.startedCenti === x.startedCenti ? out.get(list[idx - 1]!.playerId)!.rank : idx + 1;
      out.set(x.playerId, { rank, of: list.length });
    });
  }
  return out;
}
