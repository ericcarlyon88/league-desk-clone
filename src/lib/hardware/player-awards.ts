/**
 * Player hardware: awards that belong to the NFL player, not to the owner who started him.
 *
 * Pure: verified seasons and their season honours (./honours) in, one record per award won out. Shown on the player
 * pages' trophy shelf and counted in the public catalog under "Player Hardware". Owner awards (award_grants) are not
 * touched: Season MVP, All-League and Monster Game still give the owner their own grant; Offensive and Comeback Player
 * of the Year, Finals MVP and Player of the Week are player-only (no owner points).
 *
 * Every rule uses only regular-season weeks (playoffs too for Finals MVP and Monster Game) on sides whose lineup is
 * complete, like the honours. Exact ties share.
 *
 * - Season MVP, All-League First and Second Team: the season honours' picks, finished seasons only.
 * - Offensive Player of the Year: most Wins Added by a running back, receiver or tight end, the MVP excluded.
 * - Comeback Player of the Year: most Wins Added (QB/RB/WR/TE) among players who started 6+ weeks this season, 4 or
 *   fewer the season before (0 counts: hurt, cut or out of the league), and 6+ in some league season before that.
 *   The down year must have every lineup complete, so a gap in ESPN's history can't fake a down year.
 * - Finals MVP: most points among the champion's starters in the championship game (champion must match ESPN's).
 * - Player of the Week: each regular-season week's top Wins Added among QB/RB/WR/TE (the honours' week stars).
 * - Monster Game: every start at or above the Monster Game line (40.00 points), every game, even two on one roster.
 */
import type { SeasonCtx } from "./rules/types";
import type { HonourPlayer, SeasonHonours } from "./honours";
import { allComplete, finalOf, linesIndex, sides, winnerOf } from "./rules/util";
import { hasPlayerData, playerPointsUsable } from "@/lib/data/lineup-status";

export const PLAYER_AWARD_IDS = [
  "season-mvp",
  "offensive-player-of-the-year",
  "comeback-player-of-the-year",
  "finals-mvp",
  "all-league-first",
  "all-league-second",
  "player-of-the-week",
  "monster-game",
] as const;
export type PlayerAwardId = (typeof PLAYER_AWARD_IDS)[number];

export type PlayerAward = {
  awardId: PlayerAwardId;
  season: number;
  /** Week for weekly awards, null for season awards. */
  week: number | null;
  playerId: number;
  name: string;
  position: string;
  /** The league team he won it for. */
  clubId: number;
  /** Points, hundredths: that game for weekly awards, started points for season awards (FLEX points for a FLEX pick). */
  pts: number;
  /** Short reason, e.g. "+3.21 wins added". */
  note: string;
};

const OFFENCE = new Set(["RB", "WR", "TE"]);
const wins = (wa: number) => `${wa >= 0 ? "+" : "−"}${Math.abs(wa).toFixed(2)} wins added`;

/** Everyone tied with the first row on wins added and points (the honours' own order). */
function leaders(rows: HonourPlayer[]): HonourPlayer[] {
  const top = rows[0];
  return top ? rows.filter((r) => r.wa === top.wa && r.pts === top.pts) : [];
}

/** Regular-season weeks a player started, by player, for one season. */
export function startsBySeason(s: SeasonCtx): Map<number, number> {
  const weeks = new Map<number, Set<number>>();
  for (const l of s.lines ?? []) {
    if (!l.started || l.week > s.regularWeeks) continue;
    const w = weeks.get(l.playerId) ?? weeks.set(l.playerId, new Set()).get(l.playerId)!;
    w.add(l.week);
  }
  return new Map([...weeks].map(([id, w]) => [id, w.size]));
}

export const CPOY = { minStarts: 6, maxDownStarts: 4, minEarlierStarts: 6 } as const;

/**
 * All player awards. `seasons` oldest first; `honours` from seasonHonours(s, true) by year (null when not ready);
 * `monsterCenti` the locked Monster Game line.
 */
export function playerAwards(seasons: SeasonCtx[], honours: Map<number, SeasonHonours | null>, monsterCenti: number): PlayerAward[] {
  const out: PlayerAward[] = [];
  const starts = new Map(seasons.map((s) => [s.year, startsBySeason(s)]));
  const season = (s: SeasonCtx, awardId: PlayerAwardId, r: HonourPlayer, club: number, pts: number, note: string) =>
    out.push({ awardId, season: s.year, week: null, playerId: r.playerId, name: r.name, position: r.position, clubId: club, pts, note });

  seasons.forEach((s, i) => {
    const h = honours.get(s.year) ?? null;

    if (h?.final) {
      const mvp = h.skill[0];
      if (mvp) season(s, "season-mvp", mvp, mvp.mvpClubId, mvp.pts, wins(mvp.wa));

      for (const r of leaders(h.skill.filter((x) => OFFENCE.has(x.position) && x.playerId !== mvp?.playerId)))
        if (r.wa > 0) season(s, "offensive-player-of-the-year", r, r.mvpClubId, r.pts, wins(r.wa));

      const prev = seasons[i - 1];
      if (prev && prev.year === s.year - 1 && prev.complete && allComplete(prev)) {
        const down = starts.get(prev.year)!;
        const earlier = seasons.slice(0, i - 1).map((x) => starts.get(x.year)!);
        const pool = h.skill.filter(
          (r) =>
            r.weeks >= CPOY.minStarts &&
            (down.get(r.playerId) ?? 0) <= CPOY.maxDownStarts &&
            earlier.some((m) => (m.get(r.playerId) ?? 0) >= CPOY.minEarlierStarts),
        );
        for (const r of leaders(pool))
          if (r.wa > 0) season(s, "comeback-player-of-the-year", r, r.mvpClubId, r.pts, `${wins(r.wa)}, ${down.get(r.playerId) ?? 0} starts in ${prev.year}`);
      }

      for (const pk of h.picks)
        season(s, pk.team === 1 ? "all-league-first" : "all-league-second", pk.player, pk.player.clubId, pk.slot === "FLEX" ? pk.player.flex : pk.player.pts, pk.slot === "FLEX" ? "FLEX" : pk.slot);
    }

    for (const w of h?.weekStars ?? [])
      out.push({ awardId: "player-of-the-week", season: s.year, week: w.week, playerId: w.playerId, name: w.name, position: w.position, clubId: w.clubId, pts: w.pts, note: wins(w.wa) });

    if (!s.lines) return;
    const idx = linesIndex(s);

    // Finals MVP: the champion's best starter in the title game (only when the champion matches ESPN's).
    const f = s.complete ? finalOf(s) : undefined;
    const champ = f ? winnerOf(f) : null;
    if (f && champ != null && champ === s.championClubId) {
      const side = sides(f).find((x) => x.club === champ)!;
      const ls = playerPointsUsable(side.lineup) ? (idx.get(`${f.matchupPeriod}:${champ}`) ?? []).filter((l) => l.started && l.position) : [];
      const top = ls.length ? Math.max(...ls.map((l) => l.pts)) : null;
      for (const l of ls.filter((x) => x.pts === top))
        out.push({ awardId: "finals-mvp", season: s.year, week: f.matchupPeriod, playerId: l.playerId, name: l.name, position: l.position!, clubId: champ, pts: l.pts, note: "Championship game" });
    }

    // Monster Game: every qualifying start, playoffs included.
    if (hasPlayerData(s.coverage)) {
      for (const x of s.games.flatMap(sides)) {
        if (!playerPointsUsable(x.lineup)) continue;
        for (const l of idx.get(`${x.g.matchupPeriod}:${x.club}`) ?? [])
          if (l.started && l.position && l.pts >= monsterCenti)
            out.push({ awardId: "monster-game", season: s.year, week: x.g.matchupPeriod, playerId: l.playerId, name: l.name, position: l.position, clubId: x.club, pts: l.pts, note: x.g.isPlayoff ? "Playoffs" : "" });
      }
    }
  });

  const order = (id: string) => PLAYER_AWARD_IDS.indexOf(id as PlayerAwardId);
  return out.sort((a, b) => a.season - b.season || (a.week ?? 0) - (b.week ?? 0) || order(a.awardId) - order(b.awardId) || a.playerId - b.playerId);
}

