/**
 * Views derived from the league model that several pages share: standings, finishes, playoff rounds, streaks.
 * Final places always come from ESPN's final rank (season_teams.final_rank), never from regular-season order.
 */
import type { Game } from "@/lib/analytics/types";
import type { ClubSeasonStats } from "@/lib/analytics/season";
import type { League, SeasonInfo, TeamSeason } from "./model";
import { ordinal } from "./format";

export type StandingRow = { team: TeamSeason; stats: ClubSeasonStats; rank: number; streak: string };

/** Regular-season standings in ESPN's order (its playoff seed), with computed stats beside each team. */
export function standings(L: League, year: number): StandingRow[] {
  const s = L.season(year);
  if (!s) return [];
  const stats = new Map(L.stats(year).map((x) => [x.clubId, x]));
  const teams = L.teamsOf(year).filter((t) => stats.has(t.clubId));
  const byRecord = (a: TeamSeason, b: TeamSeason) => {
    const x = stats.get(a.clubId)!;
    const y = stats.get(b.clubId)!;
    return y.wins + y.ties / 2 - (x.wins + x.ties / 2) || y.pointsForCenti - x.pointsForCenti;
  };
  teams.sort((a, b) => (a.playoffSeed ?? 99) - (b.playoffSeed ?? 99) || byRecord(a, b));
  return teams.map((team, i) => ({ team, stats: stats.get(team.clubId)!, rank: team.playoffSeed ?? i + 1, streak: streakOf(L.gamesOf(year), team.clubId, s.standingsThrough) }));
}

/** Current regular-season streak, e.g. "W3", "L1". */
export function streakOf(games: Game[], clubId: number, throughWeek: number): string {
  const mine = games
    .filter((g) => !g.isPlayoff && g.awayClubId !== null && g.matchupPeriod <= throughWeek && (g.homeClubId === clubId || g.awayClubId === clubId))
    .sort((a, b) => b.matchupPeriod - a.matchupPeriod);
  let kind = "";
  let n = 0;
  for (const g of mine) {
    const r = resultFor(g, clubId);
    if (!kind) kind = r;
    if (r !== kind) break;
    n++;
  }
  return kind ? `${kind}${n}` : "—";
}

export function resultFor(g: Game, clubId: number): "W" | "L" | "T" {
  if (g.winner === "tie") return "T";
  const home = g.homeClubId === clubId;
  return (g.winner === "home") === home ? "W" : "L";
}

export const scoreFor = (g: Game, clubId: number) => (g.homeClubId === clubId ? g.homePointsCenti : g.awayPointsCenti);
export const oppOf = (g: Game, clubId: number) => (g.homeClubId === clubId ? g.awayClubId : g.homeClubId);
export const completeFor = (g: Game, clubId: number) => (g.homeClubId === clubId ? g.homeLineupComplete : g.awayLineupComplete);
export const marginOf = (g: Game) => Math.abs(g.homePointsCenti - g.awayPointsCenti);

/** A team's final place as words: Champion, Runner-up, 3rd … Sacko (ESPN's last place), or "In progress". */
export function finishLabel(team: TeamSeason | undefined, season: SeasonInfo | undefined): string {
  if (!team || !season) return "—";
  if (!season.complete || team.finalRank == null) return "In progress";
  if (team.finalRank === 1) return "Champion";
  if (team.finalRank === 2) return "Runner-up";
  if (team.finalRank === season.teamCount) return "Sacko";
  return ordinal(team.finalRank);
}

export const madePlayoffs = (team: TeamSeason | undefined, season: SeasonInfo | undefined) =>
  !!team && !!season && season.complete && team.playoffSeed != null && team.playoffSeed <= season.playoffTeams;

export type Round = { week: number; label: string; games: Game[] };

/** Winners-bracket rounds of a season (byes included), labelled from the end: Final, Semifinals, Quarterfinals. */
export function playoffRounds(L: League, year: number, tier: "WINNERS_BRACKET" | "CONSOLATION" = "WINNERS_BRACKET"): Round[] {
  const games = L.gamesOf(year).filter((g) =>
    tier === "WINNERS_BRACKET" ? g.isPlayoff && (g.playoffTier === "WINNERS_BRACKET" || g.playoffTier === null) : g.isPlayoff && g.playoffTier !== "WINNERS_BRACKET" && g.playoffTier !== null,
  );
  const weeks = [...new Set(games.map((g) => g.matchupPeriod))].sort((a, b) => a - b);
  const names = ["Final", "Semifinals", "Quarterfinals", "First round"];
  return weeks.map((w, i) => ({
    week: w,
    label: tier === "WINNERS_BRACKET" ? (names[weeks.length - 1 - i] ?? `Round ${i + 1}`) : `Week ${w}`,
    games: games.filter((g) => g.matchupPeriod === w).sort((a, b) => (a.playoffTier ?? "").localeCompare(b.playoffTier ?? "") || a.homeClubId - b.homeClubId),
  }));
}

/** The championship game: the last winners-bracket game with two teams. */
export function finalGame(L: League, year: number): Game | undefined {
  const r = playoffRounds(L, year);
  return r[r.length - 1]?.games.find((g) => g.awayClubId !== null);
}

/** Week label for any matchup period. */
export function weekLabel(season: SeasonInfo, week: number, isPlayoff: boolean): string {
  if (!isPlayoff) return `Week ${week}`;
  return `Week ${week} · playoffs`;
}

/** Weekly scores of every team in one week (regular season only), high to low. */
export function weekScores(games: Game[], week: number): { clubId: number; centi: number; game: Game }[] {
  const out: { clubId: number; centi: number; game: Game }[] = [];
  for (const g of games) {
    if (g.matchupPeriod !== week || g.awayClubId === null) continue;
    out.push({ clubId: g.homeClubId, centi: g.homePointsCenti, game: g });
    out.push({ clubId: g.awayClubId, centi: g.awayPointsCenti, game: g });
  }
  return out.sort((a, b) => b.centi - a.centi);
}
