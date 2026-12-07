/**
 * Lineup status: whether a side's player points can be trusted. This is the one place the site's hard accuracy rule
 * lives: never show or total player points for a side whose lineup is not complete.
 *
 * Every side of a verified game has one of three statuses (see GLOSSARY.md):
 *   complete        its player lines add up exactly to its score (plus any stat correction ESPN made after the game,
 *                   shown with the side). Player points may be shown and totalled.
 *   incomplete      ESPN's pre-2018 history dropped a player, so the lines come up short. Labelled on the site.
 *   no-player-data  ESPN has no player lines for the side at all (a season with lineup coverage "none").
 * Only "complete" sides' player points may be used. "incomplete" is the only status the site labels.
 *
 * The importer writes the status as matchups.home_lineup_complete / away_lineup_complete (true / false / null).
 * Everything else should read it through this module rather than comparing those flags itself.
 */
import type { Game } from "@/lib/analytics/types";

export type LineupStatus = "complete" | "incomplete" | "no-player-data";

/** The status a stored flag stands for. */
export const lineupStatus = (flag: boolean | null | undefined): LineupStatus =>
  flag === true ? "complete" : flag === false ? "incomplete" : "no-player-data";

/** One club's status in a game. A club that didn't play in it has no player data there. */
export function sideStatus(g: Game, clubId: number | null): LineupStatus {
  if (clubId !== null && clubId === g.homeClubId) return lineupStatus(g.homeLineupComplete);
  if (clubId !== null && clubId === g.awayClubId) return lineupStatus(g.awayLineupComplete);
  return "no-player-data";
}

/** Both sides of a game with their status. A bye (no away team) has one side. */
export function gameSides(g: Game): { clubId: number; week: number; status: LineupStatus }[] {
  const out = [{ clubId: g.homeClubId, week: g.matchupPeriod, status: lineupStatus(g.homeLineupComplete) }];
  if (g.awayClubId !== null) out.push({ clubId: g.awayClubId, week: g.matchupPeriod, status: lineupStatus(g.awayLineupComplete) });
  return out;
}

/**
 * A stat correction ESPN made to this side after the game (hundredths; the score minus what the starters add up to
 * now), or null. Only a complete side has one to show: its starters plus the correction equal its score exactly.
 */
export function statCorrection(g: Game, clubId: number | null): number | null {
  if (sideStatus(g, clubId) !== "complete") return null;
  const c = clubId === g.homeClubId ? g.homeStatCorrectionCenti : g.awayStatCorrectionCenti;
  return c ? c : null;
}

/** Every side with a stat correction to show, in game order. */
export function statCorrections(games: Iterable<Game>): { season: number; week: number; clubId: number; correctionCenti: number }[] {
  return [...games].flatMap((g) =>
    [g.homeClubId, g.awayClubId].flatMap((clubId) => {
      const c = clubId === null ? null : statCorrection(g, clubId);
      return c === null ? [] : [{ season: g.season, week: g.matchupPeriod, clubId: clubId!, correctionCenti: c }];
    }),
  );
}

/** May this side's player points be shown or totalled? Only a complete side's may. */
export const playerPointsUsable = (status: LineupStatus) => status === "complete";

const sidesOf = (games: Iterable<Game>) => [...games].flatMap(gameSides);

/** The sides marked incomplete, in game order. */
export const incompleteSides = (games: Iterable<Game>) => sidesOf(games).filter((x) => x.status === "incomplete");

/** True when any side of these games is marked incomplete. */
export const anyIncomplete = (games: Iterable<Game>) => incompleteSides(games).length > 0;

/** Clubs with an incomplete side in any of these games. */
export const incompleteClubs = (games: Iterable<Game>) => new Set(incompleteSides(games).map((x) => x.clubId));

/** Matchup periods with an incomplete side. */
export const incompleteWeeks = (games: Iterable<Game>) => new Set(incompleteSides(games).map((x) => x.week));

/** How many of one club's sides in these games are incomplete. */
export const incompleteCount = (games: Iterable<Game>, clubId: number) => incompleteSides(games).filter((x) => x.clubId === clubId).length;

/**
 * Every side of these games (byes aside) is complete. Use it before comparing player totals across teams: one missing
 * player would make a team look worse than it was, so the whole set is skipped instead.
 */
export const everySideComplete = (games: Iterable<Game>) => sidesOf(games).every((x) => x.status === "complete");

/**
 * The (week, club) sides whose player points may be used. Use it to total player points over the complete sides
 * only, and say on the page that incomplete weeks are left out.
 */
export function usableSides(games: Iterable<Game>): { has: (week: number, clubId: number) => boolean } {
  const ok = new Set(sidesOf(games).filter((x) => playerPointsUsable(x.status)).map((x) => `${x.week}:${x.clubId}`));
  return { has: (week, clubId) => ok.has(`${week}:${clubId}`) };
}

/** Keep only the player lines of usable sides. `week` and `clubId` read a line's matchup period and club. */
export function usableLines<T>(lines: T[], games: Iterable<Game>, week: (l: T) => number, clubId: (l: T) => number): T[] {
  const ok = usableSides(games);
  return lines.filter((l) => ok.has(week(l), clubId(l)));
}

// ---- Lineup coverage: what player data a season has at all ----

/** full = starters and bench (2018 on); starters; partial = starters with some sides incomplete; none. */
export type LineupCoverage = "full" | "starters" | "partial" | "none";
/** A season (anything with lineupCoverage) or its coverage value itself. */
type Coverage = { lineupCoverage: string | null } | string | null | undefined;
const coverageOf = (c: Coverage) => (c !== null && typeof c === "object" ? c.lineupCoverage : (c ?? null));

/** The season has player lines (some sides may still be incomplete). */
export const hasPlayerData = (c: Coverage) => {
  const v = coverageOf(c);
  return v !== null && v !== "none";
};

/** The season has bench lines too, so the best possible lineup can be worked out. */
export const hasBench = (c: Coverage) => coverageOf(c) === "full";

/** ESPN's history is missing some players this season. */
export const hasGaps = (c: Coverage) => coverageOf(c) === "partial";

/** The seasons with an incomplete side, as page text: "2013 to 2016", "2014", or null when there are none. */
export function incompleteYearsText(games: Iterable<Game>): string | null {
  const years = [...new Set([...games].filter((g) => g.homeLineupComplete === false || (g.awayClubId !== null && g.awayLineupComplete === false)).map((g) => g.season))].sort((a, b) => a - b);
  if (!years.length) return null;
  return years.length === 1 ? String(years[0]) : `${years[0]} to ${years[years.length - 1]}`;
}
