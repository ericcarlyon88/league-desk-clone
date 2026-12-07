ALTER TABLE "matchups" ADD COLUMN "decided_by_tiebreak" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "lineup_coverage" text;