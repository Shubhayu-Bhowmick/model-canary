import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./client";
import { cases, driftEvents, runTargets, runs, samples, scores, seriesPoints, targets } from "./schema";
import { SCORER_VERSION } from "../canary/scorers";

export interface SeriesRow {
  runId: string;
  startedAt: Date;
  targetLabel: string;
  targetRole: string;
  caseKey: string;
  caseDescription: string;
  assertionCount: number;
  skill: string;
  mean: number;
  n: number;
  unscorable: number;
}

/**
 * Per run, per target, per case: the mean score and sample count.
 *
 * Computed from `scores` directly rather than from `series_points`. The cache
 * is written by `canary analyze`, but reading the source keeps the chart
 * correct even when the analyse phase has not run for the newest run yet.
 * `series_points` is derived from exactly this query and safe to rebuild.
 */
export async function recentSeries(runLimit = 40): Promise<SeriesRow[]> {
  const db = getDb();

  const recentRuns = db
    .select({ id: runs.id })
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(runLimit)
    .as("recent_runs");

  const rows = await db
    .select({
      runId: runs.id,
      startedAt: runs.startedAt,
      targetLabel: targets.label,
      targetRole: targets.role,
      caseKey: cases.caseKey,
      caseDescription: cases.description,
      assertionCount: cases.assertionCount,
      skill: cases.skill,
      mean: sql<number>`coalesce(avg(${scores.value}), 0)::float8`,
      n: sql<number>`count(*)::int`,
      unscorable: sql<number>`sum(case when ${scores.outcome} = 'unscorable' then 1 else 0 end)::int`,
    })
    .from(scores)
    .innerJoin(samples, eq(samples.id, scores.sampleId))
    .innerJoin(recentRuns, eq(recentRuns.id, samples.runId))
    .innerJoin(runs, eq(runs.id, samples.runId))
    .innerJoin(targets, eq(targets.id, samples.targetId))
    .innerJoin(cases, eq(cases.id, samples.caseId))
    .where(eq(scores.scorerVersion, SCORER_VERSION))
    .groupBy(
      runs.id,
      runs.startedAt,
      targets.label,
      targets.role,
      cases.caseKey,
      cases.description,
      cases.assertionCount,
      cases.skill,
    )
    .orderBy(desc(runs.startedAt));

  return rows as SeriesRow[];
}

export interface RunSummary {
  id: string;
  startedAt: Date;
  finishedAt: Date | null;
  samples: number;
  unscorableRate: number;
}

export async function latestRun(): Promise<RunSummary | null> {
  const db = getDb();
  const [run] = await db
    .select()
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(1);
  if (!run) return null;

  const [tally] = await db
    .select({
      total: sql<number>`count(*)::int`,
      unscorable: sql<number>`sum(case when ${scores.outcome} = 'unscorable' then 1 else 0 end)::int`,
    })
    .from(scores)
    .innerJoin(samples, eq(samples.id, scores.sampleId))
    .where(and(eq(samples.runId, run.id), eq(scores.scorerVersion, SCORER_VERSION)));

  return {
    id: run.id,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    samples: tally?.total ?? 0,
    unscorableRate: tally?.total ? (tally.unscorable ?? 0) / tally.total : 0,
  };
}

/**
 * Completed runs on the CURRENT corpus version.
 *
 * Not every completed run ever. Series are keyed by corpus version, so
 * editing the corpus restarts the baseline — and a progress ring counting
 * runs the detector will never compare against would promise a readiness
 * that is not coming. The number shown is the number that matters.
 */
export async function runCount(): Promise<number> {
  const db = getDb();
  const [latest] = await db
    .select({ corpusVersionId: runs.corpusVersionId })
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(1);

  if (!latest?.corpusVersionId) return 0;

  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(runs)
    .where(
      and(
        eq(runs.status, "complete"),
        eq(runs.corpusVersionId, latest.corpusVersionId),
      ),
    );
  return row?.n ?? 0;
}

export interface DegradedTarget {
  label: string;
  reason: string;
  callsMade: number;
}

/**
 * Targets excluded from the latest run, and why.
 *
 * `model_not_found` is the one worth shouting about: hosted providers retire
 * model ids without warning, and a dead target reports no data at all rather
 * than reporting bad data. Silence is the hardest failure to notice, so it
 * gets a banner.
 */
export async function degradedInLatestRun(): Promise<DegradedTarget[]> {
  const db = getDb();
  const [run] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(1);
  if (!run) return [];

  const rows = await db
    .select({
      label: targets.label,
      reason: runTargets.degradedReason,
      callsMade: runTargets.callsMade,
    })
    .from(runTargets)
    .innerJoin(targets, eq(targets.id, runTargets.targetId))
    .where(and(eq(runTargets.runId, run.id), eq(runTargets.degraded, true)));

  return rows.map((r) => ({
    label: r.label,
    reason: r.reason ?? "unknown",
    callsMade: r.callsMade,
  }));
}


export interface DriftEventRow {
  id: string;
  targetLabel: string;
  targetRole: string;
  skill: string;
  status: "watching" | "confirmed" | "resolved" | "suppressed";
  cause: "model" | "harness_suspect" | "host_suspect";
  delta: number | null;
  qValue: number | null;
  effectSize: number | null;
  openedAt: Date;
  confirmedAt: Date | null;
}

/**
 * Events that are still live: watching or confirmed.
 *
 * `watching` has passed every statistical gate once. `confirmed` has passed
 * them on two consecutive runs, which is the claim worth acting on. Both are
 * shown, because hiding the first run of a real regression to look confident
 * is the failure mode this project exists to argue against.
 */
export async function openDriftEvents(): Promise<DriftEventRow[]> {
  const db = getDb();
  return db
    .select({
      id: driftEvents.id,
      targetLabel: targets.label,
      targetRole: targets.role,
      skill: driftEvents.skill,
      status: driftEvents.status,
      cause: driftEvents.cause,
      delta: driftEvents.delta,
      qValue: driftEvents.qValue,
      effectSize: driftEvents.effectSize,
      openedAt: driftEvents.openedAt,
      confirmedAt: driftEvents.confirmedAt,
    })
    .from(driftEvents)
    .innerJoin(targets, eq(targets.id, driftEvents.targetId))
    .where(
      and(
        eq(driftEvents.scorerVersion, SCORER_VERSION),
        sql`${driftEvents.status} in ('watching', 'confirmed')`,
      ),
    )
    .orderBy(desc(driftEvents.openedAt));
}


export interface SkillSeriesRow {
  targetLabel: string;
  targetRole: string;
  skill: string;
  startedAt: Date;
  n: number;
  mean: number;
  variance: number;
  unscorableRate: number;
}

/**
 * What the detector actually tests, as it recorded it.
 *
 * The rest of the dashboard reads per CASE, because that is the useful
 * granularity for a human reading a failure. The detector tests per SKILL —
 * its series key is (target, skill, scorer, corpus) — so a visitor comparing
 * the chart to a drift event is comparing two different things.
 *
 * These rows are written by `canary analyze` at the moment it tests them, so
 * they are the detector's own record rather than a recomputation that might
 * drift from it.
 */
export async function skillSeries(runLimit = 40): Promise<SkillSeriesRow[]> {
  const db = getDb();

  const recent = db
    .select({ id: runs.id })
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(runLimit)
    .as("recent_runs");

  return db
    .select({
      targetLabel: targets.label,
      targetRole: targets.role,
      skill: seriesPoints.skill,
      startedAt: runs.startedAt,
      n: seriesPoints.n,
      mean: seriesPoints.mean,
      variance: seriesPoints.variance,
      unscorableRate: seriesPoints.unscorableRate,
    })
    .from(seriesPoints)
    .innerJoin(recent, eq(recent.id, seriesPoints.runId))
    .innerJoin(runs, eq(runs.id, seriesPoints.runId))
    .innerJoin(targets, eq(targets.id, seriesPoints.targetId))
    .where(eq(seriesPoints.scorerVersion, SCORER_VERSION))
    .orderBy(desc(runs.startedAt));
}
