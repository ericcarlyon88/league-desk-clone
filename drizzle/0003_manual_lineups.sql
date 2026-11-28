CREATE TABLE "manual_lineup_fills" (
	"id" serial PRIMARY KEY NOT NULL,
	"season" integer NOT NULL,
	"scoring_period" integer NOT NULL,
	"club_id" integer NOT NULL,
	"player_id" integer,
	"player_name" text,
	"position" text,
	"points_centi" integer,
	"note" text,
	"loaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lineup_entries" ADD COLUMN "manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "manual_lineup_fills" ADD CONSTRAINT "manual_lineup_fills_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "manual_lineup_fills_side" ON "manual_lineup_fills" USING btree ("season","scoring_period","club_id");