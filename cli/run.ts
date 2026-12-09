import { execSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import Bottleneck from "bottleneck";
import { and, eq } from "drizzle-orm";
import { db, closeDb } from "../lib/db/client.node";
import { cases, corpusVersions, runs, runTargets, samples, targets } from "../lib/db/schema";
import { CORPUS_FILES, loadCorpus, loadTargets } from "../lib/canary/corpus";
import { createProvider, providerLimits, ReplayProvider } from "../lib/canary/providers";
import { FATAL_ERRORS } from "../lib/canary/types";
import type { EvalCase, ErrorKind } from "../lib/canary/types";


const TARGETS_PATH = "config/targets.yaml";

/**
 * A fingerprint of the CORPUS, not of the repository.
 *
 * This used to be `git rev-parse HEAD`, which was wrong in a way that would
 * have quietly ruined every series: the series key carries corpus_version, so
 * using the commit meant a README typo started a new series. Every push
 * fragmented the history it was supposed to protect.
 *
 * Hashing the cases themselves means the version changes when, and only when,
 * what we ask actually changes — a prompt, a parameter, an assertion. The
 * commit is recorded alongside for traceability, not as the key.
 */
function corpusFingerprint(evalCases: EvalCase[]): string {
  const digest = createHash("sha256");
  for (const c of [...evalCases].sort((a, b) => a.id.localeCompare(b.id))) {
    digest.update(c.id);
    digest.update(c.promptHash);
    digest.update(JSON.stringify(c.params));
    digest.update(JSON.stringify(c.assertions));
    digest.update(String(c.k));
  }
  return digest.digest("hex").slice(0, 40);
}

function currentCommit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

export async function run(opts: {
  providerOverride?: string;
  dryRun?: boolean;
  record?: boolean;
}) {
  const scale = Number(process.env.CANARY_BUDGET_SCALE ?? "1");
  const mode = process.env.CANARY_PROVIDER_MODE ?? "live";

  const [evalCases, roster] = await Promise.all([
    loadCorpus(CORPUS_FILES),
    loadTargets(TARGETS_PATH),
  ]);

  console.log(`\ncanary run · ${evalCases.length} cases · ${roster.length} targets · mode=${mode}\n`);

  // ---- corpus version -------------------------------------------------
  const versionKey = corpusFingerprint(evalCases);
  await db
    .insert(corpusVersions)
    .values({ gitSha: versionKey, caseCount: evalCases.length })
    .onConflictDoNothing();
  const [corpusVersion] = await db
    .select()
    .from(corpusVersions)
    .where(eq(corpusVersions.gitSha, versionKey));

  // ---- cases ----------------------------------------------------------
  const caseIds = new Map<string, string>();
  for (const c of evalCases) {
    await db
      .insert(cases)
      .values({
        caseKey: c.id,
        corpusVersionId: corpusVersion.id,
        skill: c.skill,
        description: c.description,
        assertionCount: c.assertions.length,
        k: c.k,
        params: c.params,
        promptHash: c.promptHash,
      })
      .onConflictDoNothing();
    const [row] = await db
      .select()
      .from(cases)
      .where(and(eq(cases.caseKey, c.id), eq(cases.corpusVersionId, corpusVersion.id)));
    caseIds.set(c.id, row.id);
  }

  // ---- targets --------------------------------------------------------
  const targetIds = new Map<string, string>();
  for (const t of roster) {
    await db
      .insert(targets)
      .values({
        provider: opts.providerOverride ?? t.provider,
        modelId: t.modelId,
        role: t.role,
        pinned: t.pinned,
        label: t.label,
        config: { key: t.key, params: t.params ?? {} },
      })
      .onConflictDoNothing();
    const [row] = await db
      .select()
      .from(targets)
      .where(
        and(
          eq(targets.provider, opts.providerOverride ?? t.provider),
          eq(targets.modelId, t.modelId),
          eq(targets.role, t.role),
        ),
      );
    targetIds.set(t.key, row.id);
  }

  // ---- the run --------------------------------------------------------
  const ghRunId = process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`;
  const [runRow] = await db
    .insert(runs)
    .values({
      corpusVersionId: corpusVersion.id,
      trigger: process.env.GITHUB_RUN_ID ? "schedule" : "manual",
      ghRunId,
    })
    .returning();

  console.log(
    `run ${runRow.id}\ncorpus ${versionKey.slice(0, 12)} · commit ${currentCommit()}\n`,
  );

  let totalOk = 0;
  let totalFailed = 0;

  for (const target of roster) {
    const providerName = opts.providerOverride ?? target.provider;
    const limits = providerLimits(providerName);
    const needed = evalCases.reduce((sum, c) => sum + c.k, 0);
    const budget = Math.floor(limits.rpd * 0.7 * scale);

    if (needed > budget) {
      console.log(
        `  ${target.label}: needs ${needed} calls, budget is ${budget} — skipping`,
      );
      await db.insert(runTargets).values({
        runId: runRow.id,
        targetId: targetIds.get(target.key)!,
        callsBudgeted: budget,
        callsMade: 0,
        degraded: true,
        degradedReason: "budget_exhausted",
      });
      continue;
    }

    // Spread calls rather than bursting: a 429 wall is indistinguishable from
    // a capability change once it reaches the scores.
    const limiter = new Bottleneck({
      minTime: Math.ceil(60_000 / limits.rpm),
      maxConcurrent: 2,
    });

    const provider = createProvider(mode === "replay" ? "replay" : providerName);
    let made = 0;
    let failed = 0;
    let fatal: ErrorKind | null = null;

    console.log(`  ${target.label} (${needed} calls, budget ${budget})`);

    for (const evalCase of evalCases) {
      if (fatal) break;
      for (let kIndex = 0; kIndex < evalCase.k; kIndex++) {
        if (opts.dryRun) {
          made++;
          continue;
        }

        const result = await limiter.schedule(() =>
          provider.complete({
            modelId: target.modelId,
            prompt: evalCase.prompt,
            params: { ...evalCase.params, ...(target.params ?? {}) },
          }),
        );

        // The natural key makes this idempotent: a retried job, a resumed run
        // after a rate-limit pause, or a double-fired cron all re-enter the
        // same work without duplicating a row.
        await db
          .insert(samples)
          .values({
            runId: runRow.id,
            caseId: caseIds.get(evalCase.id)!,
            targetId: targetIds.get(target.key)!,
            kIndex,
            request: {
              modelId: target.modelId,
              params: evalCase.params,
              promptHash: evalCase.promptHash,
            },
            responseRaw: (result.raw ?? null) as object | null,
            completionText: result.completionText,
            resolvedModel: result.resolvedModel,
            finishReason: result.finishReason,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            latencyMs: result.latencyMs,
            error: result.error,
            promptHash: evalCase.promptHash,
          })
          .onConflictDoNothing();

        // Recording turns a live run into the CI fixture set, which is what
        // lets the whole pipeline — and the drift detector itself — be tested
        // deterministically with no keys and no network.
        if (opts.record && result.raw) {
          await mkdir("fixtures/replay", { recursive: true });
          await writeFile(
            join(
              "fixtures/replay",
              ReplayProvider.fixtureName(target.modelId, evalCase.prompt),
            ),
            JSON.stringify(result.raw, null, 2),
          );
        }

        made++;
        if (result.failed) failed++;
        process.stdout.write(result.failed ? "x" : ".");

        // A retired model id or a bad key fails identically on every
        // subsequent call. Stop rather than spend the budget proving it, and
        // record a cause the dashboard can show as "gone" instead of "sick".
        if (result.errorKind && FATAL_ERRORS.has(result.errorKind)) {
          fatal = result.errorKind;
          break;
        }
      }
    }

    process.stdout.write("\n");
    if (fatal === "not_found") {
      console.log(
        `    ! ${target.modelId} is not served by ${providerName} any more.\n` +
          `      Providers retire ids without warning. Update config/targets.yaml.`,
      );
    } else if (fatal === "auth") {
      console.log(`    ! ${providerName} rejected the API key.`);
    }
    totalOk += made - failed;
    totalFailed += failed;

    await db.insert(runTargets).values({
      runId: runRow.id,
      targetId: targetIds.get(target.key)!,
      callsBudgeted: budget,
      callsMade: made,
      degraded: Boolean(fatal) || failed / Math.max(made, 1) > 0.1,
      degradedReason: fatal
        ? fatal === "not_found"
          ? "model_not_found"
          : "auth_failed"
        : failed / Math.max(made, 1) > 0.1
          ? // Named for what it measures. The unscorable RATE is a different
            // gate, applied at analyse time, because scoring has not run yet
            // when this row is written and a truncated response is a
            // successful call.
            "call_failure_rate"
          : null,
    });
  }

  await db
    .update(runs)
    .set({ status: "complete", finishedAt: new Date() })
    .where(eq(runs.id, runRow.id));

  console.log(`\n${totalOk} ok · ${totalFailed} failed`);
  console.log(`\nnpm run canary -- score --run ${runRow.id}\n`);
  await closeDb();
}
