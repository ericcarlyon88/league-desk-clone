/**
 * The record book: single-game, season and career records from verified games only.
 * Scores are team totals (always verified), so 2013 to 2016 weeks with incomplete lineups still count here; nothing
 * in this file totals player points.
 */
import type { Game } from "./types";

export type Side = { season: number; week: number; clubId: number; oppId: number; forCenti: number; againstCenti: number; result: "W" | "L" | "T"; isPlayoff: boolean; tier: string | null; game: Game };

/** Both teams scored 0: no lineups were set (abandoned teams), so the game says nothing and is left out of records. */
export const isEmptyGame = (g: Game) => g.homePointsCenti === 0 && g.awayPointsCenti === 0;

/**
 * Every decided game seen from both sides. Consolation games are kept (they're real games) but flagged by tier.
 * Games where both teams scored 0 are left out.
 */
export function sidesOf(games: Game[]): Side[] {
  const out: Side[] = [];
  for (const g of games) {
    if (g.awayClubId === null || g.winner === "undecided" || isEmptyGame(g)) continue;
    const h: Side["result"] = g.winner === "tie" ? "T" : g.winner === "home" ? "W" : "L";
    const a: Side["result"] = h === "T" ? "T" : h === "W" ? "L" : "W";
    out.push({ season: g.season, week: g.matchupPeriod, clubId: g.homeClubId, oppId: g.awayClubId, forCenti: g.homePointsCenti, againstCenti: g.awayPointsCenti, result: h, isPlayoff: g.isPlayoff, tier: g.playoffTier, game: g });
    out.push({ season: g.season, week: g.matchupPeriod, clubId: g.awayClubId, oppId: g.homeClubId, forCenti: g.awayPointsCenti, againstCenti: g.homePointsCenti, result: a, isPlayoff: g.isPlayoff, tier: g.playoffTier, game: g });
  }
  return out;
}

const top = <T,>(xs: T[], n: number, key: (x: T) => number) => [...xs].sort((a, b) => key(b) - key(a)).slice(0, n);

export type GameRecords = {
  highScores: Side[];
  lowScores: Side[];
  blowouts: Side[];
  closest: Side[];
  highCombined: Side[];
  lowCombined: Side[];
  highInLoss: Side[];
  lowInWin: Side[];
};

/** Top-n single-game records. Each game appears once in the margin and combined lists (from the winner's side). */
export function gameRecords(games: Game[], n = 10): GameRecords {
  const sides = sidesOf(games);
  const winners = sides.filter((s) => s.result === "W" || (s.result === "T" && s.clubId === s.game.homeClubId));
  return {
    highScores: top(sides, n, (s) => s.forCenti),
    lowScores: top(sides.filter((s) => s.forCenti > 0), n, (s) => -s.forCenti),
    blowouts: top(winners, n, (s) => s.forCenti - s.againstCenti),
    closest: top(winners.filter((s) => s.result === "W"), n, (s) => -(s.forCenti - s.againstCenti)),
    highCombined: top(winners, n, (s) => s.forCenti + s.againstCenti),
    lowCombined: top(winners.filter((s) => s.forCenti + s.againstCenti > 0), n, (s) => -(s.forCenti + s.againstCenti)),
    highInLoss: top(sides.filter((s) => s.result === "L"), n, (s) => s.forCenti),
    lowInWin: top(sides.filter((s) => s.result === "W"), n, (s) => -s.forCenti),
  };
}

export type Streak = { ownerId: number; kind: "W" | "L"; length: number; from: { season: number; week: number }; to: { season: number; week: number }; active: boolean };

/**
 * Longest regular-season winning and losing streaks per owner, carried across seasons (an owner's last games of one
 * season run into the first of the next). `regularWeeks` gives each season's regular-season length.
 */
export function streaks(games: Game[], ownerOf: (season: number, clubId: number) => number | null | undefined, regularWeeks: (season: number) => number): Streak[] {
  const byOwner = new Map<number, Side[]>();
  for (const s of sidesOf(games)) {
    if (s.isPlayoff || s.week > regularWeeks(s.season)) continue;
    const o = ownerOf(s.season, s.clubId);
    if (o == null) continue;
    byOwner.set(o, [...(byOwner.get(o) ?? []), s]);
  }
  const out: Streak[] = [];
  for (const [ownerId, list] of byOwner) {
    list.sort((a, b) => a.season - b.season || a.week - b.week);
    let cur: Streak | null = null;
    for (const s of list) {
      if (s.result === "T") {
        if (cur) out.push(cur);
        cur = null;
        continue;
      }
      if (cur && cur.kind === s.result) {
        cur.length++;
        cur.to = { season: s.season, week: s.week };
      } else {
        if (cur) out.push(cur);
        cur = { ownerId, kind: s.result, length: 1, from: { season: s.season, week: s.week }, to: { season: s.season, week: s.week }, active: false };
      }
    }
    if (cur) out.push({ ...cur, active: true });
  }
  return out.sort((a, b) => b.length - a.length);
}

export type CloseGames = { ownerId: number; wins: number; losses: number };

/** Record in games decided by less than `marginCenti` (default 10.00 points), regular season and playoffs. */
export function closeGameRecords(games: Game[], ownerOf: (season: number, clubId: number) => number | null | undefined, marginCenti = 1000): CloseGames[] {
  const m = new Map<number, CloseGames>();
  for (const s of sidesOf(games)) {
    if (s.result === "T" || Math.abs(s.forCenti - s.againstCenti) >= marginCenti) continue;
    if (s.isPlayoff && s.tier !== "WINNERS_BRACKET") continue;
    const o = ownerOf(s.season, s.clubId);
    if (o == null) continue;
    const r = m.get(o) ?? { ownerId: o, wins: 0, losses: 0 };
    if (s.result === "W") r.wins++;
    else r.losses++;
    m.set(o, r);
  }
  return [...m.values()];
}
