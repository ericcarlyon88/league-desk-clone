/** Home, away and division records from verified regular-season games (computed here, not taken from ESPN). */
import type { Game } from "./types";

export type WLT = { w: number; l: number; t: number };
export type Splits = { clubId: number; home: WLT; away: WLT; division: WLT; outside: WLT };

const empty = (): WLT => ({ w: 0, l: 0, t: 0 });
const add = (r: WLT, res: "W" | "L" | "T") => (res === "W" ? r.w++ : res === "L" ? r.l++ : r.t++);

export function splits(games: Game[], regularWeeks: number, divisionOf: (clubId: number) => number | null | undefined): Splits[] {
  const m = new Map<number, Splits>();
  const get = (c: number) => m.get(c) ?? (m.set(c, { clubId: c, home: empty(), away: empty(), division: empty(), outside: empty() }), m.get(c)!);
  for (const g of games) {
    if (g.isPlayoff || g.awayClubId === null || g.matchupPeriod > regularWeeks || g.winner === "undecided") continue;
    const hr: "W" | "L" | "T" = g.winner === "tie" ? "T" : g.winner === "home" ? "W" : "L";
    const ar: "W" | "L" | "T" = hr === "T" ? "T" : hr === "W" ? "L" : "W";
    const hd = divisionOf(g.homeClubId), ad = divisionOf(g.awayClubId);
    const sameDiv = hd != null && hd === ad;
    add(get(g.homeClubId).home, hr);
    add(get(g.awayClubId).away, ar);
    add(sameDiv ? get(g.homeClubId).division : get(g.homeClubId).outside, hr);
    add(sameDiv ? get(g.awayClubId).division : get(g.awayClubId).outside, ar);
  }
  return [...m.values()];
}
