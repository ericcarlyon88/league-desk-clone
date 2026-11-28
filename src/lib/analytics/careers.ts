/**
 * Owner careers and head-to-head, following a person across club names and club ids.
 * Regular season and playoffs are kept apart; consolation games are not counted as playoff games.
 */
import type { Game } from "./types";

export type SeasonTeamRef = {
  season: number;
  clubId: number;
  ownerId: number | null;
  regularWeeks: number;
  playoffSeed: number | null;
  playoffTeams: number | null;
  championClubId: number | null;
};

export type Record3 = { wins: number; losses: number; ties: number; pointsForCenti: number; pointsAgainstCenti: number };
const empty = (): Record3 => ({ wins: 0, losses: 0, ties: 0, pointsForCenti: 0, pointsAgainstCenti: 0 });

export type Career = {
  ownerId: number;
  seasons: number[];
  regular: Record3;
  playoffs: Record3;
  titles: number[];
  playoffAppearances: number[];
};

export type HeadToHead = { ownerId: number; opponentId: number; regular: Record3; playoffs: Record3 };

const isTitleBracket = (g: Game) => g.isPlayoff && (g.playoffTier === null || g.playoffTier === "WINNERS_BRACKET");

function add(rec: Record3, us: number, them: number, won: boolean | null) {
  rec.pointsForCenti += us;
  rec.pointsAgainstCenti += them;
  if (won === true) rec.wins++;
  else if (won === false) rec.losses++;
  else rec.ties++;
}

export function careers(teams: SeasonTeamRef[], games: Game[]): { careers: Career[]; h2h: HeadToHead[] } {
  const ownerOf = new Map(teams.map((t) => [`${t.season}:${t.clubId}`, t.ownerId]));
  const regWeeks = new Map(teams.map((t) => [t.season, t.regularWeeks]));
  const out = new Map<number, Career>();
  const get = (id: number) => {
    let c = out.get(id);
    if (!c) out.set(id, (c = { ownerId: id, seasons: [], regular: empty(), playoffs: empty(), titles: [], playoffAppearances: [] }));
    return c;
  };
  for (const t of teams) {
    if (t.ownerId === null) continue;
    const c = get(t.ownerId);
    if (!c.seasons.includes(t.season)) c.seasons.push(t.season);
    if (t.championClubId === t.clubId) c.titles.push(t.season);
    if (t.playoffSeed && t.playoffTeams && t.playoffSeed <= t.playoffTeams) c.playoffAppearances.push(t.season);
  }

  const pairs = new Map<string, HeadToHead>();
  const pair = (a: number, b: number) => {
    const key = `${a}:${b}`;
    let p = pairs.get(key);
    if (!p) pairs.set(key, (p = { ownerId: a, opponentId: b, regular: empty(), playoffs: empty() }));
    return p;
  };

  for (const g of games) {
    if (g.awayClubId === null || g.winner === "undecided") continue;
    const regular = !g.isPlayoff && g.matchupPeriod <= (regWeeks.get(g.season) ?? 0);
    const titleGame = isTitleBracket(g);
    if (!regular && !titleGame) continue;
    const home = ownerOf.get(`${g.season}:${g.homeClubId}`);
    const away = ownerOf.get(`${g.season}:${g.awayClubId}`);
    const homeWon = g.winner === "tie" ? null : g.winner === "home";
    const awayWon = homeWon === null ? null : !homeWon;
    const bucket = regular ? "regular" : "playoffs";
    if (home != null) add(get(home)[bucket], g.homePointsCenti, g.awayPointsCenti, homeWon);
    if (away != null) add(get(away)[bucket], g.awayPointsCenti, g.homePointsCenti, awayWon);
    if (home != null && away != null && home !== away) {
      add(pair(home, away)[bucket], g.homePointsCenti, g.awayPointsCenti, homeWon);
      add(pair(away, home)[bucket], g.awayPointsCenti, g.homePointsCenti, awayWon);
    }
  }
  for (const c of out.values()) c.seasons.sort((a, b) => a - b);
  return { careers: [...out.values()], h2h: [...pairs.values()] };
}
