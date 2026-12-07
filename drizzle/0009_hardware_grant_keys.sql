ALTER TABLE "award_grants" ADD COLUMN "rival_owner_id" integer;--> statement-breakpoint
ALTER TABLE "award_grants" ADD COLUMN "natural_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "award_grants_natural_key" ON "award_grants" USING btree ("natural_key");