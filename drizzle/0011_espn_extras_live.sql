CREATE TABLE "live_snapshots" (
	"kind" text PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"scoring_period" integer NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "draft_picks" ADD COLUMN "auto_drafted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "draft_picks" ADD COLUMN "bid_amount" integer;--> statement-breakpoint
ALTER TABLE "season_teams" ADD COLUMN "espn_extras" jsonb;