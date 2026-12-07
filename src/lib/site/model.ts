/**
 * The site's view of the league: every verified season, its teams, owners and games, loaded once per database version.
 * Pages read through this (it uses src/lib/data/league.ts underneath), so every page shows the same numbers.
 *
 * Verified only: games of an in-progress season count only through `decidedThrough`, the last week the verifier
 * confirmed. Later weeks are kept apart in `schedule` (no scores), for the remaining-schedule views and the
 * playoff-chances simulation.
 */
import { cache } from "react";
import { getDb } from "@/db/client";
import type { Db } from "@/db/client";
import { allVerified, seasonTeamsOf, verifiedSeasons } from "@/lib/data/league";
import type { Game } from "@/lib/analytics/types";
import { seasonStats, type ClubSeasonStats } from "@/lib/analytics/season";
import { careers, type Career, type HeadToHead } from "@/lib/analytics/careers";
import { deepFreeze, shared } from "@/lib/data/shared";

export type SeasonInfo = {
  year: number;
  complete: boolean;
  teamCount: number;
  regularWeeks: number;
  playoffTeams: number;
  /** Last week whose results are verified. Equal to the last playoff week for a finished season. */
  decidedThrough: number;
  /** Last regular-season week included in standings (≤ regularWeeks). */
  standingsThrough: number;
  championClubId: number | null;
  lineupCoverage: string | null;
  seedingRule: string | null;
  divisions: { id: number; name: string }[];
  verifiedAt: Date | null;
  /** ESPN's trade deadline for the season, when it has one. */
  tradeDeadline: Date | null;
};

export type TeamSeason = {
  season: number;
  clubId: number;
  name: string;
  abbrev: string | null;
  ownerId: number | null;
  ownerName: string | null;
  divisionId: number | null;
  playoffSeed: number | null;
  finalRank: number | null;
  espnExtras: import("@/db/schema").EspnTeamExtras | null;
};

export type Owner = { id: number; name: string; seasons: number[]; current: boolean };

export type League = {
  seasons: SeasonInfo[];
  season: (year: number) => SeasonInfo | undefined;
  current: SeasonInfo | undefined;
  teams: TeamSeason[];
  team: (season: number, clubId: number | null | undefined) => TeamSeason | undefined;
  teamsOf: (season: number) => TeamSeason[];
  owners: Owner[];
  owner: (id: number | null | undefined) => Owner | undefined;
  /** Verified, decided games across all seasons. */
  games: Game[];
  gamesOf: (season: number) => Game[];
  /** Future or undecided games of the in-progress season (no scores). */
  schedule: Game[];
  stats: (season: number) => ClubSeasonStats[];
  careers: Career[];
  h2h: HeadToHead[];
  ownerColor: (id: number | null | undefined) => string;
  ownerInitials: (id: number | null | undefined) => string;
};

/** Distinct chip colours, all bright enough for dark (ink) text at 4.5:1. */
const CHIP = ["#fbbf24", "#4ade80", "#38bdf8", "#e879f9", "#fb923c", "#a3e635", "#f87171", "#67e8f9", "#c4b5fd", "#fda4af", "#facc15", "#86efac", "#93c5fd", "#f0abfc", "#fdba74", "#bef264", "#e2e8f0", "#5eead4", "#fca5a5", "#d8b4fe", "#fde68a", "#99f6e4"];

export function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length === 1 ? parts[0]!.slice(0, 2) : parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export async function buildLeague(db: Db): Promise<League> {
  const [ss, all] = await Promise.all([verifiedSeasons(db), allVerified(db)]);
  const teamRows = (await Promise.all(ss.map((s) => seasonTeamsOf(db, s.year).then((ts) => ts.map((t) => ({ ...t, season: s.year }))))))
    .flat()
    .map((t) => ({ ...t, name: t.name.replace(/\s+/g, " ").trim() }));

  const seasons: SeasonInfo[] = ss.map((s) => {
    const v = s.verification as { decidedThrough?: number } | null;
    const settings = s.settings as { scheduleSettings?: { playoffSeedingRule?: string; divisions?: { id: number; name: string }[] }; tradeSettings?: { deadlineDate?: number } } | null;
    const regularWeeks = s.regularSeasonWeeks ?? 0;
    const complete = s.status === "complete";
    const decidedThrough = complete ? Math.max(s.lastScoredWeek ?? 0, regularWeeks) : (v?.decidedThrough ?? 0);
    return {
      year: s.year,
      complete,
      teamCount: s.teamCount ?? 0,
      regularWeeks,
      playoffTeams: s.playoffTeams ?? 0,
      decidedThrough,
      standingsThrough: Math.min(regularWeeks, decidedThrough),
      championClubId: complete ? s.championClubId : null,
      lineupCoverage: s.lineupCoverage,
      seedingRule: settings?.scheduleSettings?.playoffSeedingRule ?? null,
      divisions: settings?.scheduleSettings?.divisions?.map((d) => ({ id: d.id, name: d.name })) ?? [],
      verifiedAt: s.verifiedAt,
      tradeDeadline: settings?.tradeSettings?.deadlineDate ? new Date(settings.tradeSettings.deadlineDate) : null,
    };
  });
  const seasonBy = new Map(seasons.map((s) => [s.year, s]));

  const games: Game[] = [];
  const schedule: Game[] = [];
  for (const g of all.games) {
    const s = seasonBy.get(g.season);
    if (!s) continue;
    if (g.matchupPeriod <= s.decidedThrough && g.winner !== "undecided") games.push(g);
    else if (!s.complete && g.matchupPeriod > s.decidedThrough && g.awayClubId !== null) schedule.push(g);
  }
  // Playoff byes are stored as single-team games; keep them (bracket needs them) but they never count as games.
  const byes = all.games.filter((g) => g.isPlayoff && g.awayClubId === null && seasonBy.get(g.season) && g.matchupPeriod <= (seasonBy.get(g.season)!.decidedThrough || 0));

  const teamKey = (season: number, clubId: number) => `${season}:${clubId}`;
  const teamBy = new Map(teamRows.map((t) => [teamKey(t.season, t.clubId), t]));
  const ownerSeasons = new Map<number, number[]>();
  for (const t of teamRows) if (t.ownerId != null) ownerSeasons.set(t.ownerId, [...(ownerSeasons.get(t.ownerId) ?? []), t.season]);
  const currentYear = seasons[0]?.year;
  const owners: Owner[] = all.owners
    .filter((o) => ownerSeasons.has(o.id))
    .map((o) => {
      const yrs = [...new Set(ownerSeasons.get(o.id)!)].sort((a, b) => a - b);
      return { id: o.id, name: o.displayName.trim(), seasons: yrs, current: yrs.includes(currentYear ?? -1) };
    });
  const ownerBy = new Map(owners.map((o) => [o.id, o]));
  const colorOrder = [...owners].sort((a, b) => a.seasons[0]! - b.seasons[0]! || a.id - b.id);
  const colorBy = new Map(colorOrder.map((o, i) => [o.id, CHIP[i % CHIP.length]!]));

  const statsCache = new Map<number, ClubSeasonStats[]>();
  const gamesBySeason = new Map<number, Game[]>();
  for (const g of games) gamesBySeason.set(g.season, [...(gamesBySeason.get(g.season) ?? []), g]);
  for (const g of byes) gamesBySeason.set(g.season, [...(gamesBySeason.get(g.season) ?? []), g]);

  const refs = teamRows.map((t) => {
    const s = seasonBy.get(t.season)!;
    return { season: t.season, clubId: t.clubId, ownerId: t.ownerId, regularWeeks: s.standingsThrough, playoffSeed: s.complete ? t.playoffSeed : null, playoffTeams: s.playoffTeams, championClubId: s.championClubId };
  });
  const car = careers(refs, games);

  return {
    seasons,
    season: (y) => seasonBy.get(y),
    current: seasons[0],
    teams: teamRows,
    team: (season, clubId) => (clubId == null ? undefined : teamBy.get(teamKey(season, clubId))),
    teamsOf: (season) => teamRows.filter((t) => t.season === season),
    owners,
    owner: (id) => (id == null ? undefined : ownerBy.get(id)),
    games,
    gamesOf: (season) => gamesBySeason.get(season) ?? [],
    schedule,
    stats: (season) => {
      let s = statsCache.get(season);
      if (!s) {
        const info = seasonBy.get(season);
        // Frozen: the league model is shared between visits, so nothing may change these in place.
        s = deepFreeze(info ? seasonStats(gamesBySeason.get(season) ?? [], info.standingsThrough) : []);
        statsCache.set(season, s);
      }
      return s;
    },
    careers: car.careers,
    h2h: car.h2h,
    ownerColor: (id) => (id == null ? "var(--line-2)" : (colorBy.get(id) ?? "var(--line-2)")),
    ownerInitials: (id) => initials(ownerBy.get(id ?? -1)?.name ?? "?"),
  };
}

/**
 * The league model, built once per database version and shared between visits (src/lib/data/shared.ts): any write,
 * such as a refresh or an award change, makes the next view build it again from the database.
 */
export const getLeague = cache(async () => {
  const db = await getDb();
  return shared(db, "league", () => buildLeague(db));
});
