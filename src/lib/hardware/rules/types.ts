/**
 * Inputs and outputs of the award rules. Every rule is a pure function: verified data in, grant drafts out.
 * Points are integer hundredths; comparisons are exact.
 */
import type { Game } from "@/lib/analytics/types";

export type Step = "bronze" | "silver" | "gold";

export type Team = { clubId: number; ownerId: number | null; seed: number | null; finalRank: number | null; divisionId: number | null };

export type Line = { week: number; clubId: number; playerId: number; name: string; position: string | null; slot: string; started: boolean; pts: number; proj: number | null };

export type MoveItem = { playerId: number; action: "add" | "drop" | "trade"; fromClubId: number | null; toClubId: number | null };
export type Move = { id: string; week: number | null; type: string; clubId: number | null; items: MoveItem[] };

export type SeasonCtx = {
  year: number;
  complete: boolean;
  teamCount: number;
  regularWeeks: number;
  /** Last verified regular-season week (equals regularWeeks once the regular season is verified). */
  standingsThrough: number;
  /** Last verified week of any kind. */
  decidedThrough: number;
  playoffTeams: number;
  championClubId: number | null;
  /** full | starters | partial | none */
  coverage: string | null;
  slotCounts: Record<string, number>;
  teams: Team[];
  /** The season's divisions (id and ESPN's name), empty for a league without divisions. */
  divisions: { id: number; name: string }[];
  /** Verified, decided games with two teams (regular season and playoffs). */
  games: Game[];
  /** Lineup lines, or null when ESPN has none for the season. */
  lines: Line[] | null;
  /** Moves, or null when they don't match ESPN's own counts. */
  moves: Move[] | null;
  picks: { clubId: number; playerId: number }[];
};

export type Thresholds = {
  bigNumberCenti: number;
  monsterGameCenti: number;
  careerPoints: [number, number, number];
};

export type Ctx = {
  /** Oldest first. */
  seasons: SeasonCtx[];
  firstSeason: number;
  thresholds: Thresholds;
  /** Milestone ladders: the bronze, silver and gold targets, by award id (from the award's step labels). */
  stepTargets: Record<string, [number, number, number]>;
};

export type Draft = {
  awardId: string;
  step: Step | null;
  season: number;
  week: number | null;
  clubId: number;
  ownerId: number | null;
  rivalOwnerId: number | null;
  reason: string;
  /** Player awards (All-League): the NFL player, so one club can hold several picks in a season. Part of the key only. */
  playerId?: number | null;
};

export type Rule = (ctx: Ctx) => Draft[];

export const naturalKey = (d: Pick<Draft, "awardId" | "step" | "season" | "week" | "clubId" | "rivalOwnerId" | "playerId">) =>
  [d.awardId, d.step ?? "", d.season, d.week ?? "", d.clubId, d.rivalOwnerId ?? ""].join("|") + (d.playerId != null ? `|p${d.playerId}` : "");
