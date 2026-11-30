CREATE TYPE "public"."award_status" AS ENUM('enabled', 'disabled', 'archived');--> statement-breakpoint
CREATE TYPE "public"."hardware_tier" AS ENUM('dynasty', 'allpro', 'legendary', 'contender', 'starter', 'rookie', 'bench', 'practicesquad', 'waiverwire');--> statement-breakpoint
CREATE TABLE "site_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
-- No award rows were ever created under the old 5-tier enum; clear any unused ones so the cast below cannot fail.
DELETE FROM "awards" WHERE "id" NOT IN (SELECT "award_id" FROM "award_grants");--> statement-breakpoint
ALTER TABLE "awards" ALTER COLUMN "tier" SET DATA TYPE "public"."hardware_tier" USING "tier"::text::"public"."hardware_tier";--> statement-breakpoint
ALTER TABLE "award_grants" ADD COLUMN "step" text;--> statement-breakpoint
ALTER TABLE "awards" ADD COLUMN "points" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "awards" ADD COLUMN "steps" jsonb;--> statement-breakpoint
ALTER TABLE "awards" ADD COLUMN "cadence" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "awards" ADD COLUMN "status" "award_status" DEFAULT 'enabled' NOT NULL;--> statement-breakpoint
ALTER TABLE "awards" DROP COLUMN "active";--> statement-breakpoint
DROP TYPE "public"."award_tier";