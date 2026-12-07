/**
 * League Desk database schema.
 *
 * Accuracy rule: every fantasy point is stored as an integer number of hundredths ("centipoints"), never a float,
 * so sums and comparisons are exact. Convert with `src/lib/points.ts`.
 *
 * ESPN-reported values (season_teams.espn_*) are kept beside the games they should agree with, so the verifier can
 * prove every season adds up before anything is shown or written about it.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type EspnTeamExtras = {
  draftProjectedRank: number | null;
  counters: { acquisitions: number; drops: number; trades: number; lineupMoves: number; irMoves: number; budgetSpent: number } | null;
};

// ---------------------------------------------------------------------------------------------------------------
// League history
// ---------------------------------------------------------------------------------------------------------------

/** A person who has owned a club. Stable across seasons and club names. */
export const owners = pgTable("owners", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull(),
  /** ESPN member id (SWID-style GUID), when known. */
  espnMemberId: text("espn_member_id").unique(),
  active: boolean("active").notNull().default(true),
});

/** A franchise slot in the ESPN league. `id` is ESPN's team id, which stays the same across seasons. */
export const clubs = pgTable("clubs", {
  id: integer("id").primaryKey(),
  notes: text("notes"),
});

export const seasonStatus = pgEnum("season_status", ["not_imported", "in_progress", "complete"]);

export const seasons = pgTable("seasons", {
  year: integer("year").primaryKey(),
  status: seasonStatus("status").notNull().default("not_imported"),
  teamCount: integer("team_count"),
  regularSeasonWeeks: integer("regular_season_weeks"),
  playoffTeams: integer("playoff_teams"),
  /** Last scoring period ESPN reports as final. */
  lastScoredWeek: integer("last_scored_week"),
  championClubId: integer("champion_club_id").references(() => clubs.id),
  /**
   * How much player data ESPN has: full (starters + bench), starters, partial (starters, but some sides are missing
   * players; see matchups.*_lineup_complete), or none.
   */
  lineupCoverage: text("lineup_coverage"),
  /** Raw ESPN settings, kept for reference. */
  settings: jsonb("settings"),
  importedAt: timestamp("imported_at", { withTimezone: true }),
  /** Set only when the verifier passes. Pages and articles use a season only once this is set. */
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  verification: jsonb("verification"),
});

export const divisions = pgTable(
  "divisions",
  {
    season: integer("season").notNull().references(() => seasons.year),
    id: integer("id").notNull(),
    name: text("name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.season, t.id] })],
);

/** A club in one season: its name, owner, division and the record ESPN reports for it. */
export const seasonTeams = pgTable(
  "season_teams",
  {
    season: integer("season").notNull().references(() => seasons.year),
    clubId: integer("club_id").notNull().references(() => clubs.id),
    ownerId: integer("owner_id").references(() => owners.id),
    name: text("name").notNull(),
    abbrev: text("abbrev"),
    logoUrl: text("logo_url"),
    divisionId: integer("division_id"),
    espnWins: integer("espn_wins"),
    espnLosses: integer("espn_losses"),
    espnTies: integer("espn_ties"),
    espnPointsForCenti: integer("espn_points_for_centi"),
    espnPointsAgainstCenti: integer("espn_points_against_centi"),
    playoffSeed: integer("playoff_seed"),
    finalRank: integer("final_rank"),
    /**
     * Extra numbers ESPN states for the team-season, kept as ESPN gives them: draftProjectedRank (ESPN's draft-day
     * projection, recent seasons only) and counters (ESPN's own acquisitions, drops, trades, lineup moves, IR moves,
     * budget spent). Shown labelled as ESPN's.
     */
    espnExtras: jsonb("espn_extras").$type<EspnTeamExtras>(),
  },
  (t) => [primaryKey({ columns: [t.season, t.clubId] })],
);

export const matchupWinner = pgEnum("matchup_winner", ["home", "away", "tie", "undecided"]);

export const matchups = pgTable(
  "matchups",
  {
    id: serial("id").primaryKey(),
    season: integer("season").notNull().references(() => seasons.year),
    /** ESPN matchup period (a playoff round can span two scoring periods). */
    matchupPeriod: integer("matchup_period").notNull(),
    espnMatchupId: integer("espn_matchup_id").notNull(),
    homeClubId: integer("home_club_id").notNull().references(() => clubs.id),
    /** Null for a bye. */
    awayClubId: integer("away_club_id").references(() => clubs.id),
    homePointsCenti: integer("home_points_centi").notNull().default(0),
    awayPointsCenti: integer("away_points_centi").notNull().default(0),
    winner: matchupWinner("winner").notNull().default("undecided"),
    isPlayoff: boolean("is_playoff").notNull().default(false),
    /** The scores were level and ESPN's tiebreak rule decided the winner. */
    decidedByTiebreak: boolean("decided_by_tiebreak").notNull().default(false),
    /**
     * Whether each side's player lines add up exactly to its score. Null = no player data. False only happens in
     * pre-2018 seasons, where ESPN's history drops players who later left the roster; the site must not show or
     * total player points for an incomplete side.
     */
    homeLineupComplete: boolean("home_lineup_complete"),
    awayLineupComplete: boolean("away_lineup_complete"),
    /**
     * A stat correction ESPN made after the game, in hundredths (the score minus what the starters add up to now).
     * Null when there is none. Set only when ESPN's game-day stat tally explains it exactly
     * (src/lib/import/stat-corrections.ts); the side is complete when its starters plus this equal its score.
     */
    homeStatCorrectionCenti: integer("home_stat_correction_centi"),
    awayStatCorrectionCenti: integer("away_stat_correction_centi"),
    /** ESPN playoffTierType, e.g. WINNERS_BRACKET, LOSERS_CONSOLATION_LADDER, NONE. */
    playoffTier: text("playoff_tier"),
  },
  (t) => [
    uniqueIndex("matchups_season_espn_id").on(t.season, t.espnMatchupId),
    index("matchups_season_period").on(t.season, t.matchupPeriod),
  ],
);

export const players = pgTable("players", {
  /** ESPN player id. */
  id: integer("id").primaryKey(),
  fullName: text("full_name").notNull(),
  position: text("position"),
  /**
   * The latest season whose ESPN data set this name and position. An import of an older season never overwrites
   * them, so re-importing one season (or importing in any order) gives the same players table.
   */
  lastSeason: integer("last_season"),
});

/** One player on one club's roster for one scoring period, started or benched. */
export const lineupEntries = pgTable(
  "lineup_entries",
  {
    season: integer("season").notNull().references(() => seasons.year),
    scoringPeriod: integer("scoring_period").notNull(),
    clubId: integer("club_id").notNull().references(() => clubs.id),
    playerId: integer("player_id").notNull().references(() => players.id),
    /** Lineup slot label (QB, RB, WR, TE, FLEX, D/ST, K, BE, IR). */
    slot: text("slot").notNull(),
    started: boolean("started").notNull(),
    pointsCenti: integer("points_centi").notNull().default(0),
    projectedCenti: integer("projected_centi"),
    /** Added by hand from manual_lineup_fills (a starter ESPN's history dropped), not sent by ESPN. */
    manual: boolean("manual").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.season, t.scoringPeriod, t.clubId, t.playerId] })],
);

/**
 * Starters checked by hand on ESPN's site for sides whose history is missing a player (data/manual/lineup-fill.csv).
 * Kept apart from the imported rows so a re-import applies them again; each side's fills are used only while the
 * side then adds up exactly to its score. A row with no player records "checked, not on ESPN either".
 */
export const manualLineupFills = pgTable(
  "manual_lineup_fills",
  {
    id: serial("id").primaryKey(),
    season: integer("season").notNull(),
    scoringPeriod: integer("scoring_period").notNull(),
    clubId: integer("club_id").notNull(),
    playerId: integer("player_id").references(() => players.id),
    playerName: text("player_name"),
    position: text("position"),
    pointsCenti: integer("points_centi"),
    note: text("note"),
    loadedAt: timestamp("loaded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("manual_lineup_fills_side").on(t.season, t.scoringPeriod, t.clubId)],
);

export const draftPicks = pgTable(
  "draft_picks",
  {
    season: integer("season").notNull().references(() => seasons.year),
    overallPick: integer("overall_pick").notNull(),
    round: integer("round").notNull(),
    roundPick: integer("round_pick").notNull(),
    clubId: integer("club_id").notNull().references(() => clubs.id),
    playerId: integer("player_id").notNull().references(() => players.id),
    keeper: boolean("keeper").notNull().default(false),
    /** ESPN picked the player for the team (autodraft). */
    autoDrafted: boolean("auto_drafted").notNull().default(false),
    /** Auction leagues: the winning bid. Null in snake drafts. */
    bidAmount: integer("bid_amount"),
  },
  (t) => [primaryKey({ columns: [t.season, t.overallPick] })],
);

export const transactions = pgTable(
  "transactions",
  {
    /** ESPN transaction id. */
    id: text("id").primaryKey(),
    season: integer("season").notNull().references(() => seasons.year),
    scoringPeriod: integer("scoring_period"),
    type: text("type").notNull(),
    clubId: integer("club_id").references(() => clubs.id),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    /** Waiver (FAAB) bid, when ESPN gives one. */
    bidAmount: integer("bid_amount"),
    /** [{ playerId, action: add | drop | trade, fromClubId, toClubId }] */
    items: jsonb("items").notNull(),
  },
  (t) => [index("transactions_season").on(t.season)],
);

/** Every ESPN response the importer saved, so any season can be rebuilt without calling ESPN again. */
export const rawImports = pgTable("raw_imports", {
  id: serial("id").primaryKey(),
  season: integer("season").notNull(),
  view: text("view").notNull(),
  scoringPeriod: integer("scoring_period"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  sha256: text("sha256").notNull(),
  path: text("path").notNull(),
});

// ---------------------------------------------------------------------------------------------------------------
// Articles and scheduled publishing
// ---------------------------------------------------------------------------------------------------------------

export const articleStatus = pgEnum("article_status", [
  "draft",
  "scheduled",
  "held",
  "published",
  "failed",
]);

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    /** Article type key (recap, power-rankings, waiver-wire, playoff-picture, preview, custom). */
    type: text("type").notNull(),
    season: integer("season"),
    week: integer("week"),
    title: text("title").notNull(),
    dek: text("dek"),
    body: text("body").notNull(),
    status: articleStatus("status").notNull().default("draft"),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Result of the code fact check: every number and name found, and whether it matched the database. */
    factCheck: jsonb("fact_check"),
    factCheckPassed: boolean("fact_check_passed").notNull().default(false),
    /** Why an article is held (fact check failed, admin hold). */
    holdReason: text("hold_reason"),
    createdBy: text("created_by").notNull().default("ai"),
    /** Admin's order on /articles: set = shown in Top stories, in this order (1 first). Null = not featured. */
    pinOrder: integer("pin_order"),
    /** Admin's order inside the article's own week section (1 first). Null = newest first, after any ordered ones. */
    listOrder: integer("list_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("articles_status_scheduled").on(t.status, t.scheduledFor),
    uniqueIndex("articles_type_season_week").on(t.type, t.season, t.week),
  ],
);

/** When each article type is drafted and published. Times are America/Chicago. Day 0 = Sunday. */
export const articleSchedules = pgTable("article_schedules", {
  type: text("type").primaryKey(),
  label: text("label").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  draftDay: integer("draft_day").notNull(),
  draftTime: text("draft_time").notNull(),
  publishDay: integer("publish_day").notNull(),
  publishTime: text("publish_time").notNull(),
  autoPublish: boolean("auto_publish").notNull().default(true),
  firstWeek: integer("first_week").notNull().default(1),
  /** Null = through the final. */
  lastWeek: integer("last_week"),
});

export const jobStatus = pgEnum("job_status", ["queued", "running", "done", "failed"]);

export const jobs = pgTable(
  "jobs",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    status: jobStatus("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    payload: jsonb("payload"),
    lastError: text("last_error"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    maxAttempts: integer("max_attempts").notNull().default(3),
    /** While running: when the claim lapses, so a job whose worker died is picked up again. */
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    result: jsonb("result"),
    /** One job per key (e.g. "refresh:2026-12-01T11:00Z"), so a recurring slot is never queued twice. */
    dedupeKey: text("dedupe_key").unique(),
  },
  (t) => [index("jobs_due").on(t.status, t.runAt)],
);

// ---------------------------------------------------------------------------------------------------------------
// Hardware (awards)
// ---------------------------------------------------------------------------------------------------------------

/**
 * The tiers, top to bottom (hardware-design/awards-spec.json). Founder sits above the nine ranked tiers: original
 * members still playing, worth no points. Waiver Wire holds the penalties.
 */
export const hardwareTier = pgEnum("hardware_tier", [
  "founder",
  "dynasty",
  "allpro",
  "legendary",
  "contender",
  "starter",
  "rookie",
  "bench",
  "practicesquad",
  "waiverwire",
]);

/**
 * enabled: granted and shown. disabled: paused, no new grants, earned ones stay (drawn "paused").
 * archived: retired from the catalog, earned ones stay in cabinets (drawn "retired"). Earned grants are never removed.
 */
export const awardStatus = pgEnum("award_status", ["enabled", "disabled", "archived"]);

export const awards = pgTable("awards", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  tier: hardwareTier("tier").notNull(),
  /** The exact rule, in words. */
  description: text("description").notNull(),
  /** Points for the Hardware Score (negative for Waiver Wire). For milestone ladders, the gold step. */
  points: integer("points").notNull().default(0),
  /** Milestone ladders only: each step's label and points, bronze to gold. Each step is its own grant. */
  steps: jsonb("steps").$type<{ step: "bronze" | "silver" | "gold"; label: string; points: number }[]>(),
  /** e.g. "Weekly · Per game". */
  cadence: text("cadence").notNull().default(""),
  /** Key of the code rule that grants it automatically; null = granted by hand. */
  ruleKey: text("rule_key"),
  /** Picks the icon in src/components/hardware/hardware-art.ts; the award id. */
  artKey: text("art_key"),
  status: awardStatus("status").notNull().default("enabled"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const awardGrants = pgTable(
  "award_grants",
  {
    id: serial("id").primaryKey(),
    awardId: text("award_id").notNull().references(() => awards.id),
    /** Milestone ladders: which step this grant is (each step is its own grant). Null for other awards. */
    step: text("step"),
    season: integer("season").notNull(),
    week: integer("week"),
    clubId: integer("club_id").notNull().references(() => clubs.id),
    ownerId: integer("owner_id").references(() => owners.id),
    /** The fact behind it, in words, e.g. "Scored 187.42 in week 6". */
    reason: text("reason").notNull(),
    /** Per-rival awards (Landlord): the owner beaten. Null otherwise. */
    rivalOwnerId: integer("rival_owner_id"),
    /**
     * One grant per award, step, season, week, club and rival: "award|step|season|week|club|rival". Unique, so running
     * the rules twice can never duplicate a trophy. Null only for grants made by hand before this column existed.
     */
    naturalKey: text("natural_key"),
    grantedBy: text("granted_by").notNull().default("rule"),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedReason: text("revoked_reason"),
  },
  (t) => [index("award_grants_club").on(t.clubId), index("award_grants_season").on(t.season), uniqueIndex("award_grants_natural_key").on(t.naturalKey)],
);

// ---------------------------------------------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------------------------------------------

export const adminRole = pgEnum("admin_role", ["owner", "editor", "viewer"]);

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: adminRole("role").notNull().default("editor"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
});

/** Signed-in admin sessions. Only a SHA-256 of the cookie token is stored, so a leaked database can't sign anyone in. */
export const adminSessions = pgTable(
  "admin_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id").notNull().references(() => adminUsers.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("admin_sessions_user").on(t.userId)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    detail: jsonb("detail"),
  },
  (t) => [index("audit_log_at").on(t.at)],
);

/**
 * The latest live (unverified) ESPN data for the current week: rosters with injury status and projections, and the
 * free-agent pool. Replaced on each fetch; shown only on the live pages, always labelled as live, never mixed with
 * verified results.
 */
export const liveSnapshots = pgTable("live_snapshots", {
  kind: text("kind").primaryKey(),
  season: integer("season").notNull(),
  scoringPeriod: integer("scoring_period").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  data: jsonb("data").notNull(),
});

/** Site-wide settings an admin can change. One row per key (see src/lib/settings.ts). */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by"),
});
