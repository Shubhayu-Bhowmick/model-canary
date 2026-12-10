import { readFile } from "node:fs/promises";
import { and, desc, eq, inArray } from "drizzle-orm";
import { parse } from "yaml";
import { db, closeDb } from "../lib/db/client.node";
import {
  cases, driftEvents, runTargets, runs, samples, scores, seriesPoints, targets,
} from "../lib/db/schema";
import { mean, variance } from "../lib/canary/stats";
import { detect, type SeriesInput } from "../lib/canary/detect";
import { SCORER_VERSION } from "../lib/canary/scorers";

interface DetectorConfig {
  baselineRuns: number;
  effectFloor: number;
  fdrQ: number;
  confirmationRuns: number;
  resolveAfterRuns: number;
  degradedThreshold: number;
  cusumK: number;
  cusumH: number;
  minStdDev: number;
  permutations: number;
}

interface SeriesKey {
  targetId: string;
  targetLabel: string;
  targetRole: string;
  modelId: string;
  skill: string;
}

const keyOf = (s: SeriesKey) => `${s.targetId}\u0000${s.skill}`;

/**
 * Fewest baseline RUNS a series needs before it may be tested.
 *
 * Counted in runs, not samples, because the constraint is combinatorial. A
 * permutation test over 3 current and B baseline values has C(3+B, 3)
 * distinct arrangements, and the smallest p-value it can produce is 1/C.
 * Against a Benjamini-Hochberg threshold of (1/9)*0.10 = 0.0111 at rank one:
 *
 *   1 run  (B=3)    20 splits   min p 0.0500   cannot reject
 *   2 runs (B=6)    84 splits   min p 0.0119   cannot reject
 *   3 runs (B=9)   220 splits   min p 0.0045   can reject
 *
 * Below three runs the test is not merely weak, it is incapable: it would
 * report "no drift" with certainty whatever the models did. A gate that can
 * only return one answer is worse than no gate, because it looks like
 * evidence. So the series abstains instead, and says so.
 */
const MIN_BASELINE_RUNS = 3;

export async function analyze(opts: { run?: string }) {
  const cfg = parse(
    await readFile("config/detector.yaml", "utf8"),
  ) as DetectorConfig;

  // The window plus the run under test.
  const recent = await db
    .select({ id: runs.id, startedAt: runs.startedAt, corpusVersionId: runs.corpusVersionId })
    .from(runs)
    .where(eq(runs.status, "complete"))
    .orderBy(desc(runs.startedAt))
    .limit(cfg.baselineRuns + 1);

  if (recent.length === 0) {
    console.log("\nNo completed runs.\n");
    await closeDb();
    return;
  }

  const target = opts.run && opts.run !== "latest" ? opts.run : recent[0].id;
  const targetIndex = recent.findIndex((r) => r.id === target);
  if (targetIndex === -1) {
    console.error(`Run ${target} is not among the last ${cfg.baselineRuns + 1} completed runs.`);
    process.exit(1);
  }

  const baselineRunIds = recent.slice(targetIndex + 1).map((r) => r.id);
  const allRunIds = [target, ...baselineRunIds];

  const header = `\ncanary analyze · run ${target}\n` +
    `baseline ${baselineRunIds.length} of ${cfg.baselineRuns} runs · scorer ${SCORER_VERSION}\n`;

  // ---- which targets were degraded, per run ---------------------------
  const degraded = new Set<string>();
  for (const row of await db
    .select({ runId: runTargets.runId, targetId: runTargets.targetId })
    .from(runTargets)
    .where(and(inArray(runTargets.runId, allRunIds), eq(runTargets.degraded, true)))) {
    degraded.add(`${row.runId}\u0000${row.targetId}`);
  }

  /*
   * Degradation by unscorable rate, which is the rule the parameters page
   * publishes and the one `run` cannot apply.
   *
   * `run` sets run_targets.degraded before scoring has happened, so the only
   * thing it can measure is the rate of failed CALLS. A response that arrived
   * and was then truncated at max_tokens is a successful call and an
   * unscorable score — invisible to that check, and exactly the case this
   * threshold exists for. The flag it writes is still honoured (a dead model
   * or an exhausted budget is real), and this adds the half it could not see.
   */
  // ---- every scored sample in the window ------------------------------
  const rows = await db
    .select({
      runId: samples.runId,
      targetId: samples.targetId,
      targetLabel: targets.label,
      targetRole: targets.role,
      modelId: targets.modelId,
      skill: cases.skill,
      corpusVersionId: cases.corpusVersionId,
      value: scores.value,
      outcome: scores.outcome,
    })
    .from(scores)
    .innerJoin(samples, eq(samples.id, scores.sampleId))
    .innerJoin(targets, eq(targets.id, samples.targetId))
    .innerJoin(cases, eq(cases.id, samples.caseId))
    .where(and(inArray(samples.runId, allRunIds), eq(scores.scorerVersion, SCORER_VERSION)));

  const corpusVersionId = recent[targetIndex].corpusVersionId;

  const tally = new Map<string, { total: number; unscorable: number }>();
  for (const r of rows) {
    const k = `${r.runId}\u0000${r.targetId}`;
    const t = tally.get(k) ?? { total: 0, unscorable: 0 };
    t.total++;
    if (r.outcome === "unscorable") t.unscorable++;
    tally.set(k, t);
  }
  const labelOf = new Map(rows.map((r) => [r.targetId, r.targetLabel]));
  const degradedNow: string[] = [];
  for (const [k, t] of tally) {
    if (t.total > 0 && t.unscorable / t.total > cfg.degradedThreshold) {
      if (!degraded.has(k) && k.startsWith(`${target}\u0000`)) {
        const targetId = k.split("\u0000")[1];
        degradedNow.push(
          `${labelOf.get(targetId) ?? targetId} — ` +
            `${t.unscorable}/${t.total} samples unscorable ` +
            `(${((t.unscorable / t.total) * 100).toFixed(0)}%)`,
        );
      }
      degraded.add(k);
    }
  }

  // Series are keyed by target and skill, and only the CURRENT corpus
  // version is compared. A corpus change means the question changed, and
  // pooling across it would be exactly the mistake the key exists to prevent.
  console.log(header);
  if (degradedNow.length > 0) {
    // Dropping three series without a word would be the same silence this
    // project exists to complain about.
    console.log(
      `  excluded this run, above the ${(cfg.degradedThreshold * 100).toFixed(0)}% unscorable threshold:`,
    );
    for (const d of degradedNow) {
      console.log(`    ${d}`);
    }
    console.log(
      `  Its samples are kept and recomputable; they are not counted as zero.\n`,
    );
  }

  const series = new Map<
    string,
    SeriesKey & { current: number[]; baseline: number[]; perRun: Map<string, number[]>; unscorable: number; n: number }
  >();

  // Why rows get dropped, so the "nothing to test" branch can explain itself
  // rather than blaming a sample count that was never the real constraint.
  const dropped = { corpus: 0, degraded: 0 };
  const foreignCorpusRuns = new Set<string>();

  for (const r of rows) {
    if (r.corpusVersionId !== corpusVersionId) {
      dropped.corpus++;
      foreignCorpusRuns.add(r.runId);
      continue;
    }
    if (degraded.has(`${r.runId}\u0000${r.targetId}`)) {
      dropped.degraded++;
      continue;
    }

    const k = keyOf(r);
    const entry =
      series.get(k) ??
      {
        targetId: r.targetId,
        targetLabel: r.targetLabel,
        targetRole: r.targetRole,
        modelId: r.modelId,
        skill: r.skill,
        current: [] as number[],
        baseline: [] as number[],
        perRun: new Map<string, number[]>(),
        unscorable: 0,
        n: 0,
      };

    if (r.outcome === "unscorable" || r.value === null) {
      entry.unscorable++;
    } else {
      entry.n++;
      (r.runId === target ? entry.current : entry.baseline).push(r.value);
      entry.perRun.set(r.runId, [...(entry.perRun.get(r.runId) ?? []), r.value]);
    }
    series.set(k, entry);
  }

  // ---- materialise series points for the run under test ---------------
  for (const s of series.values()) {
    if (s.current.length === 0) continue;
    await db
      .insert(seriesPoints)
      .values({
        runId: target,
        targetId: s.targetId,
        skill: s.skill,
        scorerVersion: SCORER_VERSION,
        corpusVersionId,
        n: s.current.length,
        mean: mean(s.current),
        variance: variance(s.current),
        unscorableRate: s.unscorable / Math.max(s.unscorable + s.current.length, 1),
      })
      .onConflictDoNothing();
  }

  // ---- test every series ----------------------------------------------
  const baselineRunsFor = (s: { perRun: Map<string, number[]> }) =>
    [...s.perRun.keys()].filter((runId) => runId !== target).length;

  const testable = [...series.values()].filter(
    (s) => s.current.length > 0 && baselineRunsFor(s) >= MIN_BASELINE_RUNS,
  );

  if (testable.length === 0) {
    const withCurrent = [...series.values()].filter((s) => s.current.length > 0);
    const thinBaseline = withCurrent.filter(
      (s) => baselineRunsFor(s) < MIN_BASELINE_RUNS,
    );
    const haveRuns = Math.max(0, ...withCurrent.map(baselineRunsFor));

    console.log(`  Nothing testable yet. Series points written for this run.\n`);
    console.log(`  ${series.size} series in scope · ${withCurrent.length} have samples in this run`);

    if (dropped.corpus > 0) {
      // The usual cause, and the one worth naming. Series are keyed by corpus
      // version on purpose: a changed corpus is a changed question, and
      // pooling across it would compare answers to two different exams. The
      // cost is that editing the corpus restarts every baseline, which is the
      // correct trade and should still be said out loud.
      console.log(
        `\n  ${dropped.corpus} scored samples sit on a different corpus version and were\n` +
          `  excluded. ${foreignCorpusRuns.size} of the ${allRunIds.length} runs in the window predate the\n` +
          `  current corpus (${corpusVersionId.slice(0, 8)}).\n` +
          `\n  This is deliberate, not a bug: a changed corpus is a changed question,\n` +
          `  so the baseline restarts rather than pooling across it. Detection\n` +
          `  resumes at ${MIN_BASELINE_RUNS} baseline runs on this corpus — ${haveRuns} so far, so ${Math.max(0, MIN_BASELINE_RUNS - haveRuns)} more.`,
      );
    }
    if (dropped.degraded > 0) {
      console.log(`\n  ${dropped.degraded} samples excluded from degraded target-runs.`);
    }
    if (dropped.corpus === 0 && thinBaseline.length > 0) {
      console.log(
        `\n  ${thinBaseline.length} series have fewer than ${MIN_BASELINE_RUNS} baseline runs ` +
          `(${haveRuns} so far). Below that the\n` +
          `  permutation test cannot reach a p-value small enough to survive the\n` +
          `  multiple-comparison correction, so these abstain rather than\n` +
          `  reporting a "no drift" that was guaranteed in advance.`,
      );
    }
    console.log();
    await closeDb();
    return;
  }

  const byKey = new Map(testable.map((s) => [keyOf(s), s]));

  const inputs: SeriesInput[] = testable.map((s) => ({
    key: keyOf(s),
    role: s.targetRole,
    modelId: s.modelId,
    skill: s.skill,
    current: s.current,
    baseline: s.baseline,
    trailingMeans: [...s.perRun.entries()]
      .filter(([runId]) => runId !== target)
      .map(([, v]) => mean(v)),
  }));

  const { flagged: flaggedVerdicts, controlMoved, rosterHasSubject } = detect(inputs, {
    effectFloor: cfg.effectFloor,
    fdrQ: cfg.fdrQ,
    cusumK: cfg.cusumK,
    cusumH: cfg.cusumH,
    minStdDev: cfg.minStdDev,
    permutations: cfg.permutations,
  });

  const flagged = flaggedVerdicts.map((v) => ({
    v,
    s: byKey.get(v.key)!,
  }));

  console.log(`  ${testable.length} series tested · ${flagged.length} past both gates`);

  // detect() only sees TESTABLE series, so its view of the roster is really
  // "is a subject old enough to be tested". A subject that was added or
  // re-roled yesterday is on the roster and absent from that set, and
  // reporting it as control-only would be false.
  const subjectOnRoster = [...series.values()].some(
    (x) => x.targetRole === "subject",
  );
  const subjectRuns = Math.max(
    0,
    ...[...series.values()]
      .filter((x) => x.targetRole === "subject")
      .map((x) => [...x.perRun.keys()].filter((r) => r !== target).length),
  );

  if (!subjectOnRoster) {
    // Said on every run, not only when something fires. A reader who sees
    // "harness_suspect" on an event deserves to know whether the data said
    // so or the roster did.
    console.log(
      `  ! roster is control-only: no target has role "subject", so no event\n` +
        `    can be attributed to model drift. The cause field is decided by the\n` +
        `    roster, not by the data, until a subject is added.`,
    );
  } else if (!rosterHasSubject) {
    console.log(
      `  ! a subject is on the roster but not yet testable ` +
        `(${subjectRuns} of ${MIN_BASELINE_RUNS} baseline runs).\n` +
        `    Until it can be tested there is nothing to contrast the controls\n` +
        `    against, so causes are still being decided by the roster rather\n` +
        `    than by the data.`,
    );
  } else if (controlMoved) {
    console.log(
      `  ! a control moved — events published as harness-suspect, not model drift`,
    );
  }
  console.log();

  // ---- open, confirm, resolve -----------------------------------------
  // Suppressed events are loaded too. They are not "open", but a suppressed
  // series that keeps flagging would otherwise open a brand new event on the
  // very next run, which would make suppression a button that does nothing.
  const open = await db
    .select()
    .from(driftEvents)
    .where(
      inArray(driftEvents.status, ["watching", "confirmed", "suppressed"]),
    );

  const openByKey = new Map(
    open.map((e) => [`${e.targetId}\u0000${e.skill}`, e]),
  );
  const flaggedKeys = new Set(flagged.map((f) => f.v.key));

  for (const { v, s: ser } of flagged) {
    const k = v.key;
    const existing = openByKey.get(k);
    const cause = v.cause;

    if (existing?.status === "suppressed") {
      // Keep measuring it, keep it off the dashboard. Suppression silences
      // the alert, never the measurement.
      console.log(
        `  suppressed ${ser.targetLabel} · ${ser.skill}  ` +
          `Δ${v.delta.toFixed(3)} (still flagging, not reported)`,
      );
    } else if (!existing) {
      await db.insert(driftEvents).values({
        targetId: ser.targetId,
        skill: ser.skill,
        scorerVersion: SCORER_VERSION,
        delta: v.delta,
        pValue: v.p,
        qValue: v.q,
        effectSize: v.d,
        cause,
        status: "watching",
      });
      console.log(
        `  WATCHING  ${ser.targetLabel} · ${ser.skill}  ` +
          `Δ${v.delta.toFixed(3)} q=${v.q.toFixed(4)}` +
          (v.cusumAlarm ? `  cusum:${v.cusumAlarm}` : ""),
      );
    } else if (existing.status === "watching") {
      // Second consecutive run agreeing. This is the confirmation gate, and
      // it is the single largest reduction in false alarms available.
      await db
        .update(driftEvents)
        .set({
          status: "confirmed",
          confirmedAt: new Date(),
          delta: v.delta,
          pValue: v.p,
          qValue: v.q,
          effectSize: v.d,
          cause,
        })
        .where(eq(driftEvents.id, existing.id));
      console.log(
        `  CONFIRMED ${ser.targetLabel} · ${ser.skill}  ` +
          `Δ${v.delta.toFixed(3)} q=${v.q.toFixed(4)}  cause=${cause}`,
      );
    }
  }

  // An open event whose series has sat inside the band for long enough.
  for (const [k, event] of openByKey) {
    if (flaggedKeys.has(k)) continue;
    // A suppressed event stays suppressed. Auto-resolving it would hand it
    // back a status it could then be re-opened from.
    if (event.status === "suppressed") continue;
    const s = series.get(k);
    if (!s) continue;

    const recentMeans = [...s.perRun.entries()]
      .slice(-cfg.resolveAfterRuns)
      .map(([, v]) => mean(v));
    const quiet =
      recentMeans.length >= cfg.resolveAfterRuns &&
      recentMeans.every(
        (m) => Math.abs(m - mean(s.baseline)) < cfg.effectFloor,
      );

    if (quiet) {
      await db
        .update(driftEvents)
        .set({ status: "resolved", resolvedAt: new Date() })
        .where(eq(driftEvents.id, event.id));
      console.log(`  RESOLVED  ${s.targetLabel} · ${s.skill}`);
    }
  }

  if (flagged.length === 0 && openByKey.size === 0) {
    console.log("  No drift. Every series is inside its band.");
  }
  console.log();
  await closeDb();
}
