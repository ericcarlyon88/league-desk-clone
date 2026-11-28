CREATE TYPE "public"."admin_role" AS ENUM('owner', 'editor', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."article_status" AS ENUM('draft', 'scheduled', 'held', 'published', 'failed');--> statement-breakpoint
CREATE TYPE "public"."award_tier" AS ENUM('championship', 'season', 'weekly', 'career', 'shame');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."matchup_winner" AS ENUM('home', 'away', 'tie', 'undecided');--> statement-breakpoint
CREATE TYPE "public"."season_status" AS ENUM('not_imported', 'in_progress', 'complete');--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "admin_role" DEFAULT 'editor' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disabled_at" timestamp with time zone,
	CONSTRAINT "admin_users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "article_schedules" (
	"type" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"draft_day" integer NOT NULL,
	"draft_time" text NOT NULL,
	"publish_day" integer NOT NULL,
	"publish_time" text NOT NULL,
	"auto_publish" boolean DEFAULT true NOT NULL,
	"first_week" integer DEFAULT 1 NOT NULL,
	"last_week" integer
);
--> statement-breakpoint
CREATE TABLE "articles" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"season" integer,
	"week" integer,
	"title" text NOT NULL,
	"dek" text,
	"body" text NOT NULL,
	"status" "article_status" DEFAULT 'draft' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"published_at" timestamp with time zone,
	"fact_check" jsonb,
	"fact_check_passed" boolean DEFAULT false NOT NULL,
	"hold_reason" text,
	"created_by" text DEFAULT 'ai' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text,
	"detail" jsonb
);
--> statement-breakpoint
CREATE TABLE "award_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"award_id" text NOT NULL,
	"season" integer NOT NULL,
	"week" integer,
	"club_id" integer NOT NULL,
	"owner_id" integer,
	"reason" text NOT NULL,
	"granted_by" text DEFAULT 'rule' NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text
);
--> statement-breakpoint
CREATE TABLE "awards" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"tier" "award_tier" NOT NULL,
	"description" text NOT NULL,
	"rule_key" text,
	"art_key" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clubs" (
	"id" integer PRIMARY KEY NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "divisions" (
	"season" integer NOT NULL,
	"id" integer NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "divisions_season_id_pk" PRIMARY KEY("season","id")
);
--> statement-breakpoint
CREATE TABLE "draft_picks" (
	"season" integer NOT NULL,
	"overall_pick" integer NOT NULL,
	"round" integer NOT NULL,
	"round_pick" integer NOT NULL,
	"club_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"keeper" boolean DEFAULT false NOT NULL,
	CONSTRAINT "draft_picks_season_overall_pick_pk" PRIMARY KEY("season","overall_pick")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"status" "job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"payload" jsonb,
	"last_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lineup_entries" (
	"season" integer NOT NULL,
	"scoring_period" integer NOT NULL,
	"club_id" integer NOT NULL,
	"player_id" integer NOT NULL,
	"slot" text NOT NULL,
	"started" boolean NOT NULL,
	"points_centi" integer DEFAULT 0 NOT NULL,
	"projected_centi" integer,
	CONSTRAINT "lineup_entries_season_scoring_period_club_id_player_id_pk" PRIMARY KEY("season","scoring_period","club_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "matchups" (
	"id" serial PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"matchup_period" integer NOT NULL,
	"espn_matchup_id" integer NOT NULL,
	"home_club_id" integer NOT NULL,
	"away_club_id" integer,
	"home_points_centi" integer DEFAULT 0 NOT NULL,
	"away_points_centi" integer DEFAULT 0 NOT NULL,
	"winner" "matchup_winner" DEFAULT 'undecided' NOT NULL,
	"is_playoff" boolean DEFAULT false NOT NULL,
	"playoff_tier" text
);
--> statement-breakpoint
CREATE TABLE "owners" (
	"id" serial PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"espn_member_id" text,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "owners_espn_member_id_unique" UNIQUE("espn_member_id")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" integer PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"position" text
);
--> statement-breakpoint
CREATE TABLE "raw_imports" (
	"id" serial PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"view" text NOT NULL,
	"scoring_period" integer,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sha256" text NOT NULL,
	"path" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "season_teams" (
	"season" integer NOT NULL,
	"club_id" integer NOT NULL,
	"owner_id" integer,
	"name" text NOT NULL,
	"abbrev" text,
	"logo_url" text,
	"division_id" integer,
	"espn_wins" integer,
	"espn_losses" integer,
	"espn_ties" integer,
	"espn_points_for_centi" integer,
	"espn_points_against_centi" integer,
	"playoff_seed" integer,
	"final_rank" integer,
	CONSTRAINT "season_teams_season_club_id_pk" PRIMARY KEY("season","club_id")
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"year" integer PRIMARY KEY NOT NULL,
	"status" "season_status" DEFAULT 'not_imported' NOT NULL,
	"team_count" integer,
	"regular_season_weeks" integer,
	"playoff_teams" integer,
	"last_scored_week" integer,
	"champion_club_id" integer,
	"settings" jsonb,
	"imported_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"verification" jsonb
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"scoring_period" integer,
	"type" text NOT NULL,
	"club_id" integer,
	"processed_at" timestamp with time zone,
	"items" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "award_grants" ADD CONSTRAINT "award_grants_award_id_awards_id_fk" FOREIGN KEY ("award_id") REFERENCES "public"."awards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_grants" ADD CONSTRAINT "award_grants_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_grants" ADD CONSTRAINT "award_grants_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft_picks" ADD CONSTRAINT "draft_picks_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft_picks" ADD CONSTRAINT "draft_picks_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft_picks" ADD CONSTRAINT "draft_picks_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD CONSTRAINT "lineup_entries_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_home_club_id_clubs_id_fk" FOREIGN KEY ("home_club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_away_club_id_clubs_id_fk" FOREIGN KEY ("away_club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_teams" ADD CONSTRAINT "season_teams_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_teams" ADD CONSTRAINT "season_teams_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_teams" ADD CONSTRAINT "season_teams_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_champion_club_id_clubs_id_fk" FOREIGN KEY ("champion_club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_season_seasons_year_fk" FOREIGN KEY ("season") REFERENCES "public"."seasons"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "articles_status_scheduled" ON "articles" USING btree ("status","scheduled_for");--> statement-breakpoint
CREATE UNIQUE INDEX "articles_type_season_week" ON "articles" USING btree ("type","season","week");--> statement-breakpoint
CREATE INDEX "audit_log_at" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "award_grants_club" ON "award_grants" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "award_grants_season" ON "award_grants" USING btree ("season");--> statement-breakpoint
CREATE INDEX "jobs_due" ON "jobs" USING btree ("status","run_at");--> statement-breakpoint
CREATE UNIQUE INDEX "matchups_season_espn_id" ON "matchups" USING btree ("season","espn_matchup_id");--> statement-breakpoint
CREATE INDEX "matchups_season_period" ON "matchups" USING btree ("season","matchup_period");--> statement-breakpoint
CREATE INDEX "transactions_season" ON "transactions" USING btree ("season");