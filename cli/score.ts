import { readFile } from "node:fs/promises";
import { desc, eq } from "drizzle-orm";
import { db, closeDb } from "../lib/db/client.node";
import { cases, runs, samples, scores, targets } from "../lib/db/schema";
import { CORPUS_FILES, loadCorpus } from "../lib/canary/corpus";
import { SCORER_VERSION, schemaRefs, scoreSample } from "../lib/canary/scorers";



export async function score(opts: { run?: string }) {
  const runId =
    !opts.run || opts.run === "latest"
      ? (await db.select().from(runs).orderBy(desc(runs.startedAt)).limit(1))[0]?.id
      : opts.run;

  if (!runId) {
    console.error("No runs found. Run `npm run canary -- run` first.");
    process.exit(1);
  }

  const evalCases = await loadCorpus(CORPUS_FILES);
  const byKey = new Map(evalCases.map((c) => [c.id, c]));

  // The only I/O the scorers touch, done here so they stay pure.
  const schemas: Record<string, object> = {};
  for (const ref of schemaRefs(evalCases)) {
    schemas[ref] = JSON.parse(await readFile(ref, "utf8"));
  }

  const rows = await db
    .select({
      sampleId: samples.id,
      caseKey: cases.caseKey,
      targetLabel: targets.label,
      completionText: samples.completionText,
      finishReason: samples.finishReason,
      error: samples.error,
    })
    .from(samples)
    .innerJoin(cases, eq(samples.caseId, cases.id))
    .innerJoin(targets, eq(samples.targetId, targets.id))
    .where(eq(samples.runId, runId));

  console.log(`\ncanary score · run ${runId} · ${rows.length} samples · scorer ${SCORER_VERSION}\n`);

  const tally = { pass: 0, fail: 0, unscorable: 0 };
  // Keyed by TARGET and case, never case alone. Pooling across targets would
  // hide the thing this project exists to find: one model moving while the
  // others hold still.
  const perSeries = new Map<
    string,
    { target: string; caseKey: string; values: number[]; unscorable: number; reasons: Set<string> }
  >();
  const failures: string[] = [];

  for (const row of rows) {
    const evalCase = byKey.get(row.caseKey);
    if (!evalCase) continue;

    const result = scoreSample(
      evalCase,
      {
        completionText: row.completionText,
        finishReason: row.finishReason,
        error: row.error,
        failed: Boolean(row.error),
      },
      schemas,
    );

    await db
      .insert(scores)
      .values({
        sampleId: row.sampleId,
        scorerVersion: SCORER_VERSION,
        outcome: result.outcome,
        value: result.value,
        detail: { assertions: result.assertions, reason: result.reason ?? null },
      })
      .onConflictDoNothing();

    tally[result.outcome]++;
    // Recorded whether or not it scored. A case that is 100% unscorable used
    // to vanish from this table entirely — the reader saw a clean report and
    // no sign that three cases never ran. Silence is the hardest failure to
    // notice, which is the whole reason this project exists.
    const key = `${row.targetLabel}\u0000${row.caseKey}`;
    const entry =
      perSeries.get(key) ??
      {
        target: row.targetLabel,
        caseKey: row.caseKey,
        values: [] as number[],
        unscorable: 0,
        reasons: new Set<string>(),
      };
    if (result.value !== null) {
      entry.values.push(result.value);
    } else {
      entry.unscorable++;
      if (result.reason) entry.reasons.add(result.reason);
    }
    perSeries.set(key, entry);
    for (const a of result.assertions) {
      if (!a.passed) {
        failures.push(`${row.targetLabel} · ${row.caseKey} · ${a.type}: ${a.detail}`);
      }
    }
  }

  console.log(`  pass ${tally.pass}   fail ${tally.fail}   unscorable ${tally.unscorable}\n`);

  // The number that matters at this stage. On a PINNED control, wide variance
  // means the harness is wrong, and nothing built on top of it would mean
  // anything. This is the Phase 0 gate.
  const byTarget = new Map<
    string,
    { target: string; caseKey: string; values: number[]; unscorable: number; reasons: Set<string> }[]
  >();
  for (const entry of perSeries.values()) {
    byTarget.set(entry.target, [...(byTarget.get(entry.target) ?? []), entry]);
  }

  for (const [target, series] of byTarget) {
    console.log(`  ${target}`);
    console.log("    case                        n   mean    variance   unscorable");
    for (const { caseKey, values, unscorable, reasons } of series) {
      const n = values.length;
      const mean = n ? values.reduce((a, b) => a + b, 0) / n : 0;
      const variance = n ? values.reduce((a, b) => a + (b - mean) ** 2, 0) / n : 0;
      const note =
        unscorable > 0
          ? `  ${unscorable}  ${[...reasons][0] ?? ""}`
          : "   -";
      console.log(
        `    ${caseKey.padEnd(26)} ${String(n).padStart(2)}   ` +
          (n ? `${mean.toFixed(3)}   ${variance.toFixed(4)}` : `  -       -    `) +
          note,
      );
    }
    console.log();
  }

  if (failures.length > 0) {
    const unique = [...new Set(failures)];
    console.log(
      `\n  failed assertions: ${unique.length} distinct, ${failures.length} across all samples`,
    );
    for (const f of unique.slice(0, 12)) console.log(`    ${f}`);
    if (unique.length > 12) console.log(`    ... and ${unique.length - 12} more`);
  }

  console.log();
  await closeDb();
}
