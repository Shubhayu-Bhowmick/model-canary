ALTER TABLE "cases" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "cases" ADD COLUMN "assertion_count" integer DEFAULT 0 NOT NULL;