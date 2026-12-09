CREATE TYPE "public"."event_cause" AS ENUM('model', 'harness_suspect', 'host_suspect');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('watching', 'confirmed', 'resolved', 'suppressed');--> statement-breakpoint
CREATE TYPE "public"."outcome" AS ENUM('pass', 'fail', 'unscorable');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('running', 'complete', 'failed');--> statement-breakpoint
CREATE TYPE "public"."subscriber_status" AS ENUM('pending', 'confirmed', 'unsubscribed');--> statement-breakpoint
CREATE TYPE "public"."target_role" AS ENUM('subject', 'control', 'replica', 'judge');--> statement-breakpoint
CREATE TABLE "cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_key" text NOT NULL,
	"corpus_version_id" uuid NOT NULL,
	"skill" text NOT NULL,
	"k" integer DEFAULT 3 NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prompt_hash" text NOT NULL,
	"retired_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "corpus_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"git_sha" text NOT NULL,
	"case_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drift_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"skill" text NOT NULL,
	"scorer_version" text NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"delta" double precision NOT NULL,
	"p_value" double precision NOT NULL,
	"q_value" double precision NOT NULL,
	"effect_size" double precision NOT NULL,
	"cause" "event_cause" DEFAULT 'model' NOT NULL,
	"status" "event_status" DEFAULT 'watching' NOT NULL,
	"suppressed_reason" text,
	"issue_number" integer,
	"issue_url" text
);
--> statement-breakpoint
CREATE TABLE "judge_calibration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"judge_target_id" uuid NOT NULL,
	"n" integer NOT NULL,
	"agreement" double precision NOT NULL,
	"kappa" double precision,
	"gate_passed" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"calls_budgeted" integer DEFAULT 0 NOT NULL,
	"calls_made" integer DEFAULT 0 NOT NULL,
	"degraded" boolean DEFAULT false NOT NULL,
	"degraded_reason" text
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"corpus_version_id" uuid NOT NULL,
	"status" "run_status" DEFAULT 'running' NOT NULL,
	"trigger" text DEFAULT 'schedule' NOT NULL,
	"gh_run_id" text
);
--> statement-breakpoint
CREATE TABLE "samples" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"case_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"k_index" integer NOT NULL,
	"request" jsonb NOT NULL,
	"response_raw" jsonb,
	"completion_text" text,
	"resolved_model" text,
	"finish_reason" text,
	"prompt_tokens" integer,
	"completion_tokens" integer,
	"latency_ms" integer,
	"error" text,
	"prompt_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scores" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"sample_id" bigserial NOT NULL,
	"scorer_version" text NOT NULL,
	"outcome" "outcome" NOT NULL,
	"value" double precision,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"scored_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "series_points" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"skill" text NOT NULL,
	"scorer_version" text NOT NULL,
	"corpus_version_id" uuid NOT NULL,
	"n" integer NOT NULL,
	"mean" double precision NOT NULL,
	"variance" double precision NOT NULL,
	"unscorable_rate" double precision DEFAULT 0 NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscribers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"status" "subscriber_status" DEFAULT 'pending' NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"role" "target_role" NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"label" text NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cases" ADD CONSTRAINT "cases_corpus_version_id_corpus_versions_id_fk" FOREIGN KEY ("corpus_version_id") REFERENCES "public"."corpus_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drift_events" ADD CONSTRAINT "drift_events_target_id_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judge_calibration" ADD CONSTRAINT "judge_calibration_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judge_calibration" ADD CONSTRAINT "judge_calibration_judge_target_id_targets_id_fk" FOREIGN KEY ("judge_target_id") REFERENCES "public"."targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_targets" ADD CONSTRAINT "run_targets_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_targets" ADD CONSTRAINT "run_targets_target_id_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_corpus_version_id_corpus_versions_id_fk" FOREIGN KEY ("corpus_version_id") REFERENCES "public"."corpus_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_target_id_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_sample_id_samples_id_fk" FOREIGN KEY ("sample_id") REFERENCES "public"."samples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_points" ADD CONSTRAINT "series_points_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_points" ADD CONSTRAINT "series_points_target_id_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."targets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_points" ADD CONSTRAINT "series_points_corpus_version_id_corpus_versions_id_fk" FOREIGN KEY ("corpus_version_id") REFERENCES "public"."corpus_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cases_natural_key" ON "cases" USING btree ("case_key","corpus_version_id");--> statement-breakpoint
CREATE INDEX "cases_skill_idx" ON "cases" USING btree ("skill");--> statement-breakpoint
CREATE UNIQUE INDEX "corpus_versions_sha" ON "corpus_versions" USING btree ("git_sha");--> statement-breakpoint
CREATE UNIQUE INDEX "drift_events_natural_key" ON "drift_events" USING btree ("target_id","skill","scorer_version","opened_at");--> statement-breakpoint
CREATE INDEX "drift_events_status_idx" ON "drift_events" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "judge_calibration_natural_key" ON "judge_calibration" USING btree ("run_id","judge_target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "run_targets_natural_key" ON "run_targets" USING btree ("run_id","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "runs_gh_run_id" ON "runs" USING btree ("gh_run_id");--> statement-breakpoint
CREATE INDEX "runs_started_idx" ON "runs" USING btree ("started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "samples_natural_key" ON "samples" USING btree ("run_id","case_id","target_id","k_index");--> statement-breakpoint
CREATE INDEX "samples_run_idx" ON "samples" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "samples_target_case_idx" ON "samples" USING btree ("target_id","case_id");--> statement-breakpoint
CREATE INDEX "samples_resolved_model_idx" ON "samples" USING btree ("resolved_model");--> statement-breakpoint
CREATE UNIQUE INDEX "scores_natural_key" ON "scores" USING btree ("sample_id","scorer_version");--> statement-breakpoint
CREATE INDEX "scores_version_idx" ON "scores" USING btree ("scorer_version");--> statement-breakpoint
CREATE UNIQUE INDEX "series_points_natural_key" ON "series_points" USING btree ("run_id","target_id","skill","scorer_version");--> statement-breakpoint
CREATE INDEX "series_points_series_idx" ON "series_points" USING btree ("target_id","skill","scorer_version");--> statement-breakpoint
CREATE UNIQUE INDEX "subscribers_email" ON "subscribers" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "targets_natural_key" ON "targets" USING btree ("provider","model_id","role");