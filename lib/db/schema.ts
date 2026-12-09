import {
  bigserial,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * One rule shapes this schema: the raw provider response is the source of
 * truth and everything else is derived and rebuildable. That is what lets a
 * rubric change re-score every night already recorded without spending an
 * API call.
 *
 * The second rule is that idempotency is enforced here, not in the runner.
 * Every write path has a natural key, so a retried Actions job, a resumed run
 * after a rate-limit pause, or a double-fired cron can all re-enter the same
 * work without duplicating a row.
 */

export const targetRole = pgEnum("target_role", [
  "subject", // what we are watching for drift
  "control", // pinned open weights; should not move
  "replica", // same weights as a control, different host
  "judge", // grades what no parser can decide
]);

export const runStatus = pgEnum("run_status", ["running", "complete", "failed"]);

export const outcome = pgEnum("outcome", [
  "pass",
  "fail",
  // Provider error, truncation, quota exhaustion, judge failure. Never folded
  // into `fail` — that is how a bad night at a provider becomes a fake
  // capability regression.
  "unscorable",
]);

export const eventStatus = pgEnum("event_status", [
  "watching", // detected once, awaiting confirmation
  "confirmed", // survived the confirmation gate; issue opened
  "resolved", // back inside the band
  "suppressed", // a gate blocked it; reason recorded
]);

export const eventCause = pgEnum("event_cause", [
  "model", // controls stayed flat
  "harness_suspect", // controls moved too
  "host_suspect", // one control diverged from its replica
]);

export const subscriberStatus = pgEnum("subscriber_status", [
  "pending",
  "confirmed",
  "unsubscribed",
]);

/* ---------------------------------------------------------------- roster -- */

export const targets = pgTable(
  "targets",
  {
    id: uuid().defaultRandom().primaryKey(),
    provider: text().notNull(),
    modelId: text().notNull(),
    role: targetRole().notNull(),
    /** False for a floating alias the vendor may swap underneath us. */
    pinned: boolean().notNull().default(false),
    label: text().notNull(),
    /** Request defaults, per-provider budget, corpus subset. */
    config: jsonb().notNull().default({}),
    active: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("targets_natural_key").on(t.provider, t.modelId, t.role)],
);

/* ---------------------------------------------------------------- corpus -- */

export const corpusVersions = pgTable(
  "corpus_versions",
  {
    id: uuid().defaultRandom().primaryKey(),
    /**
     * A fingerprint of the cases themselves — prompts, params, assertions —
     * not of the commit. Using the commit would mean a README typo started a
     * new series, since the series key carries corpus_version.
     */
    gitSha: text().notNull(),
    caseCount: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("corpus_versions_sha").on(t.gitSha)],
);

export const cases = pgTable(
  "cases",
  {
    id: uuid().defaultRandom().primaryKey(),
    /** The immutable id from the YAML file, e.g. json.nested_schema.001 */
    caseKey: text().notNull(),
    corpusVersionId: uuid()
      .notNull()
      .references(() => corpusVersions.id),
    skill: text().notNull(),
    /** Plain language for the dashboard; a case id explains nothing. */
    description: text().notNull().default(""),
    /** How many checks run against each answer. The score's denominator. */
    assertionCount: integer().notNull().default(0),
    k: integer().notNull().default(3),
    params: jsonb().notNull().default({}),
    /** Hash of the fully rendered prompt. Proves the question never changed. */
    promptHash: text().notNull(),
    retiredAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex("cases_natural_key").on(t.caseKey, t.corpusVersionId),
    index("cases_skill_idx").on(t.skill),
  ],
);

/* ------------------------------------------------------------------ runs -- */

export const runs = pgTable(
  "runs",
  {
    id: uuid().defaultRandom().primaryKey(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
    corpusVersionId: uuid()
      .notNull()
      .references(() => corpusVersions.id),
    status: runStatus().notNull().default("running"),
    trigger: text().notNull().default("schedule"),
    /** GitHub Actions run id. The natural key that makes retries idempotent. */
    ghRunId: text(),
  },
  (t) => [
    uniqueIndex("runs_gh_run_id").on(t.ghRunId),
    index("runs_started_idx").on(t.startedAt),
  ],
);

export const runTargets = pgTable(
  "run_targets",
  {
    id: uuid().defaultRandom().primaryKey(),
    runId: uuid()
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    targetId: uuid()
      .notNull()
      .references(() => targets.id),
    callsBudgeted: integer().notNull().default(0),
    callsMade: integer().notNull().default(0),
    /** Excluded from baselines and barred from raising alerts. */
    degraded: boolean().notNull().default(false),
    degradedReason: text(),
  },
  (t) => [uniqueIndex("run_targets_natural_key").on(t.runId, t.targetId)],
);

/* --------------------------------------------------------------- samples -- */

export const samples = pgTable(
  "samples",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    runId: uuid()
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    caseId: uuid()
      .notNull()
      .references(() => cases.id),
    targetId: uuid()
      .notNull()
      .references(() => targets.id),
    /** Which of the k samples this is. Part of the idempotency key. */
    kIndex: integer().notNull(),

    request: jsonb().notNull(),
    /**
     * The complete provider payload, untouched. The largest column in the
     * database and deliberately so: it is what makes re-scoring free. Aged out
     * after 90 days while completionText, metadata and scores are kept forever.
     */
    responseRaw: jsonb(),
    /** Extracted separately so pruning responseRaw does not lose the answer. */
    completionText: text(),

    /** What the API said it served, which may differ from what we asked for. */
    resolvedModel: text(),
    finishReason: text(),
    promptTokens: integer(),
    completionTokens: integer(),
    latencyMs: integer(),
    error: text(),
    promptHash: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("samples_natural_key").on(t.runId, t.caseId, t.targetId, t.kIndex),
    index("samples_run_idx").on(t.runId),
    index("samples_target_case_idx").on(t.targetId, t.caseId),
    index("samples_resolved_model_idx").on(t.resolvedModel),
  ],
);

/* ---------------------------------------------------------------- scores -- */

export const scores = pgTable(
  "scores",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    sampleId: bigserial({ mode: "number" })
      .notNull()
      .references(() => samples.id, { onDelete: "cascade" }),
    /**
     * Changing a scorer writes new rows rather than overwriting old ones, and
     * analysis always filters a series to one version. Without this, improving
     * your own scorer reads as the model getting worse.
     */
    scorerVersion: text().notNull(),
    outcome: outcome().notNull(),
    /** Fraction of assertions passed, in [0, 1]. Null when unscorable. */
    value: doublePrecision(),
    detail: jsonb().notNull().default({}),
    scoredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("scores_natural_key").on(t.sampleId, t.scorerVersion),
    index("scores_version_idx").on(t.scorerVersion),
  ],
);

/* -------------------------------------------------------------- analysis -- */

/** A cache. Derived entirely from `scores` and safe to drop and rebuild. */
export const seriesPoints = pgTable(
  "series_points",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    runId: uuid()
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    targetId: uuid()
      .notNull()
      .references(() => targets.id),
    skill: text().notNull(),
    scorerVersion: text().notNull(),
    corpusVersionId: uuid()
      .notNull()
      .references(() => corpusVersions.id),

    n: integer().notNull(),
    mean: doublePrecision().notNull(),
    variance: doublePrecision().notNull(),
    unscorableRate: doublePrecision().notNull().default(0),
    observedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("series_points_natural_key").on(
      t.runId,
      t.targetId,
      t.skill,
      t.scorerVersion,
    ),
    index("series_points_series_idx").on(t.targetId, t.skill, t.scorerVersion),
  ],
);

export const driftEvents = pgTable(
  "drift_events",
  {
    id: uuid().defaultRandom().primaryKey(),
    targetId: uuid()
      .notNull()
      .references(() => targets.id),
    skill: text().notNull(),
    scorerVersion: text().notNull(),

    openedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp({ withTimezone: true }),
    resolvedAt: timestamp({ withTimezone: true }),

    /** Negative means the score fell. Direction is not a verdict. */
    delta: doublePrecision().notNull(),
    pValue: doublePrecision().notNull(),
    /** After Benjamini-Hochberg across the night's family of tests. */
    qValue: doublePrecision().notNull(),
    effectSize: doublePrecision().notNull(),

    cause: eventCause().notNull().default("model"),
    status: eventStatus().notNull().default("watching"),
    suppressedReason: text(),

    issueNumber: integer(),
    issueUrl: text(),
  },
  (t) => [
    uniqueIndex("drift_events_natural_key").on(
      t.targetId,
      t.skill,
      t.scorerVersion,
      t.openedAt,
    ),
    index("drift_events_status_idx").on(t.status),
  ],
);

/**
 * The judge is a model too, so it can drift underneath the thing it measures.
 * Agreement against gold labels is tracked per run and gates judged alerts.
 */
export const judgeCalibration = pgTable(
  "judge_calibration",
  {
    id: uuid().defaultRandom().primaryKey(),
    runId: uuid()
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    judgeTargetId: uuid()
      .notNull()
      .references(() => targets.id),
    n: integer().notNull(),
    agreement: doublePrecision().notNull(),
    /** Raw agreement alone hides a judge that always answers the same way. */
    kappa: doublePrecision(),
    gatePassed: boolean().notNull(),
  },
  (t) => [uniqueIndex("judge_calibration_natural_key").on(t.runId, t.judgeTargetId)],
);

/* ----------------------------------------------------------- newsletter -- */

export const subscribers = pgTable(
  "subscribers",
  {
    id: uuid().defaultRandom().primaryKey(),
    email: text().notNull(),
    status: subscriberStatus().notNull().default("pending"),
    /** Signed; used for both double opt-in and one-click unsubscribe. */
    token: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp({ withTimezone: true }),
  },
  (t) => [uniqueIndex("subscribers_email").on(t.email)],
);
