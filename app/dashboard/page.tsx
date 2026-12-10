import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Canvas, CornerAction } from "@/components/canvas";
import { Sparkline } from "./sparkline";
import { Watercolor } from "./watercolor";
import { ProgressRing } from "./progress-ring";
import {
  openDriftEvents,
  skillSeries,
  degradedInLatestRun,
  latestRun,
  recentSeries,
  runCount,
  type SeriesRow,
} from "@/lib/db/queries";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Nightly scores for every target under test, against a baseline of previous runs.",
};

/** Baseline window from the parameters page. Detection is gated on it. */
/** The full trailing window a series is eventually tested against. */
const BASELINE_RUNS = 14;

/**
 * Where detection actually switches on — not the same number, and the
 * difference matters to anyone reading the ring and wondering how long they
 * are waiting. Below three baseline runs the permutation test cannot reach a
 * p-value small enough to survive the multiple-comparison correction, so it
 * would report "no drift" with certainty. Between three and fourteen the
 * detector works, with less power than it will have later.
 */
const MIN_BASELINE_RUNS = 3;

interface Series {
  targetLabel: string;
  targetRole: string;
  caseKey: string;
  caseDescription: string;
  assertionCount: number;
  skill: string;
  values: number[];
  latest: number;
  n: number;
}

function toSeries(rows: SeriesRow[]): Series[] {
  const byKey = new Map<string, SeriesRow[]>();
  for (const row of rows) {
    const key = `${row.targetLabel}::${row.caseKey}`;
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }

  return [...byKey.values()].map((group) => {
    // recentSeries returns newest first; a chart reads oldest to newest.
    const ordered = [...group].sort((a, b) => +a.startedAt - +b.startedAt);
    const values = ordered.map((r) => r.mean);
    const head = ordered[ordered.length - 1];
    return {
      targetLabel: head.targetLabel,
      targetRole: head.targetRole,
      caseKey: head.caseKey,
      caseDescription: head.caseDescription,
      assertionCount: head.assertionCount,
      skill: head.skill,
      values,
      latest: values[values.length - 1] ?? 0,
      n: ordered.reduce((sum, r) => sum + r.n, 0),
    };
  });
}

async function loadDashboard() {
  "use cache";
  // Data changes a few times a day. Re-querying Neon on every page view would
  // burn free-tier compute for no freshness, and Neon autosuspends besides.
  cacheLife("minutes");

  const [rows, run, runs, degraded, events, skills] = await Promise.all([
    recentSeries(40),
    latestRun(),
    runCount(),
    degradedInLatestRun(),
    openDriftEvents(),
    skillSeries(40),
  ]);
  return { series: toSeries(rows), run, runs, degraded, events, skills };
}

export default async function Dashboard() {
  let data: Awaited<ReturnType<typeof loadDashboard>> | null = null;
  let error: string | null = null;

  try {
    data = await loadDashboard();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const byTarget = new Map<string, Series[]>();
  for (const s of data?.series ?? []) {
    byTarget.set(s.targetLabel, [...(byTarget.get(s.targetLabel) ?? []), s]);
  }

  const runs = data?.runs ?? 0;
  /*
   * The headline must agree with the panel above it. It was computed from
   * the run count alone, so it announced "No drift detected" directly
   * beneath a confirmed drift event — the summary contradicting the finding
   * it was summarising. On a site whose argument is that silent failure is
   * the hard kind, a reassuring headline that is not reading the data is the
   * worst available bug.
   */
  const openCount = (data?.events ?? []).length;

  // "Collecting" means detection cannot fire yet, which is true below three
  // runs — not below fourteen. Treating the full window as the threshold
  // claimed the dashboard was blind for five times longer than it is.
  const collecting = runs < MIN_BASELINE_RUNS;

  return (
    <Canvas>
      <Watercolor />
      <CornerAction href="https://github.com/Shubhayu-Bhowmick/model-canary">
        Star on GitHub
      </CornerAction>
      <SiteHeader />

      <main className="relative z-10 w-full px-6 py-12 sm:px-10">
        <div
          className="rise flex flex-wrap items-center justify-between gap-6"
          style={{ "--delay": "0ms" } as React.CSSProperties}
        >
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight">Latest run</h1>
            {data?.run && (
              <p className="mt-2 font-mono text-sm text-ink-2">
                {new Date(data.run.startedAt).toISOString().replace("T", " ").slice(0, 16)} UTC
              </p>
            )}
          </div>
          <ProgressRing
            value={runs}
            total={collecting ? MIN_BASELINE_RUNS : BASELINE_RUNS}
          />
        </div>

        {error && (
          <div className="glass rise mt-8 border-drift/30 p-7">
            <p className="font-semibold">The dashboard could not reach the database.</p>
            <p className="mt-2 font-mono text-sm text-ink-2">{error}</p>
          </div>
        )}

        {!error && (data?.skills ?? []).length > 0 && (
          <section
            className="rise mt-12"
            style={{ "--delay": "40ms" } as React.CSSProperties}
          >
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink-2">
              What the detector tests
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-2">
              The chart below this is per question. The detector works one level
              up, per skill — these are the series it actually tests, recorded
              by the analyse step at the moment it tested them.
            </p>
            <div className="glass mt-5 overflow-x-auto p-2">
              <table className="w-full min-w-[34rem] border-collapse text-sm">
                <thead>
                  <tr className="text-left font-mono text-[0.68rem] uppercase tracking-[0.12em] text-ink-2">
                    <th className="px-4 py-3 font-medium">Target</th>
                    <th className="px-4 py-3 font-medium">Skill</th>
                    <th className="px-4 py-3 font-medium">Mean</th>
                    <th className="px-4 py-3 font-medium">Variance</th>
                    <th className="px-4 py-3 font-medium">n</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.skills ?? [])
                    .filter((r) => {
                      const newest = data?.skills?.[0]?.startedAt;
                      return newest
                        ? new Date(r.startedAt).getTime() ===
                            new Date(newest).getTime()
                        : true;
                    })
                    .map((r) => (
                      <tr
                        key={`${r.targetLabel}-${r.skill}`}
                        className="border-t border-ink/8"
                      >
                        <td className="px-4 py-3 font-medium">{r.targetLabel}</td>
                        <td className="px-4 py-3 text-ink-2">
                          {r.skill.replace(/_/g, " ")}
                        </td>
                        <td className="px-4 py-3 font-mono">{r.mean.toFixed(3)}</td>
                        <td className="px-4 py-3 font-mono text-ink-2">
                          {r.variance.toFixed(4)}
                        </td>
                        <td className="px-4 py-3 font-mono text-ink-2">{r.n}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {!error && (data?.events ?? []).length > 0 && (
          <section
            className="rise mt-8"
            style={{ "--delay": "60ms" } as React.CSSProperties}
          >
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink-2">
              Open drift events
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {(data?.events ?? []).map((e) => {
                const confirmed = e.status === "confirmed";
                const suspect = e.cause === "harness_suspect";
                return (
                  <div
                    key={e.id}
                    className={`glass p-6 ${
                      suspect
                        ? "border-watch/40"
                        : confirmed
                          ? "border-drift/50"
                          : "border-watch/30"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold">{e.targetLabel}</p>
                      <span
                        className={`font-mono text-[0.68rem] uppercase tracking-[0.14em] ${
                          confirmed ? "text-drift" : "text-watch"
                        }`}
                      >
                        {e.status}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-sm text-ink-2">
                      {e.skill.replace(/_/g, " ")}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 font-mono text-sm">
                      {e.delta !== null && (
                        <span>
                          Δ{e.delta > 0 ? "+" : ""}
                          {e.delta.toFixed(3)}
                        </span>
                      )}
                      {e.qValue !== null && <span className="text-ink-2">q={e.qValue.toFixed(4)}</span>}
                      {e.effectSize !== null && (
                        <span className="text-ink-2">d={e.effectSize.toFixed(1)}</span>
                      )}
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-ink-2">
                      {suspect
                        ? "A control moved in the same run, so this is published as harness-suspect rather than model drift. The measurement is in question, not the model."
                        : confirmed
                          ? "Passed every gate on two consecutive runs. This is the claim worth acting on."
                          : "Passed every gate once. It is held here until a second run agrees, because one run is not evidence."}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {!error && (
          <>
            {(data?.degraded ?? []).length > 0 && (
              <div
                className="glass rise mt-8 border-drift/40 p-7"
                style={{ "--delay": "40ms" } as React.CSSProperties}
              >
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-drift">
                  Target excluded
                </p>
                <ul className="mt-3 space-y-2">
                  {(data?.degraded ?? []).map((d) => (
                    <li key={d.label} className="text-sm leading-relaxed">
                      <span className="font-mono font-semibold">{d.label}</span>{" "}
                      <span className="text-ink-2">
                        {d.reason === "model_not_found" ? (
                          <>
                            is no longer served by its provider. Hosted
                            providers retire model ids without warning, and the
                            run stopped after {d.callsMade} call
                            {d.callsMade === 1 ? "" : "s"} rather than spend the
                            budget confirming it.
                          </>
                        ) : d.reason === "auth_failed" ? (
                          <>rejected the API key.</>
                        ) : d.reason === "budget_exhausted" ? (
                          <>needs more calls than its daily budget allows.</>
                        ) : (
                          <>was excluded: {d.reason}.</>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-ink-2">
                  An excluded target reports nothing at all rather than
                  reporting something wrong, which is the harder failure to
                  notice.
                </p>
              </div>
            )}

            {/* Honest status. The detector does not exist yet, so this says
                what is true — collecting a baseline — rather than "all clear",
                which would be a claim nothing is currently checking. */}
            <div
              className="glass glass-hover rise mt-8 p-8"
              style={{ "--delay": "80ms" } as React.CSSProperties}
            >
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
                Status
              </p>
              <p className="mt-3 text-2xl font-bold tracking-tight">
                {collecting
                  ? "Collecting baseline"
                  : openCount > 0
                    ? openCount === 1
                      ? "1 open drift event"
                      : `${openCount} open drift events`
                    : "No drift detected"}
              </p>
              <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">
                {collecting ? (
                  <>
                    {runs} of {MIN_BASELINE_RUNS} baseline runs on the current
                    corpus. Detection activates at {MIN_BASELINE_RUNS}, which is
                    the point where the test can reject at all — below that it
                    would report no drift with certainty, whatever the models
                    did. Until then these are scores, not findings, and no
                    alert can fire.
                  </>
                ) : openCount > 0 ? (
                  <>
                    Detection is live on {runs} baseline runs. See the open
                    {openCount === 1 ? " event" : " events"} above for what
                    moved and how it has been attributed.
                    {runs < BASELINE_RUNS && (
                      <> Power keeps improving until the window fills at {BASELINE_RUNS}.</>
                    )}
                  </>
                ) : runs < BASELINE_RUNS ? (
                  <>
                    Detection is live on {runs} baseline runs. Every series is
                    inside its band. Power keeps improving until the window
                    fills at {BASELINE_RUNS}.
                  </>
                ) : (
                  <>
                    Every series is inside its band against the trailing{" "}
                    {BASELINE_RUNS}-run baseline.
                  </>
                )}
              </p>

              <Link
                href="/docs/drift-detection"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
              >
                How detection works
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>

            <dl className="mt-6 grid gap-5 sm:grid-cols-3">
              {[
                { label: "Completed runs", value: String(runs) },
                { label: "Samples last run", value: String(data?.run?.samples ?? 0) },
                {
                  label: "Unscorable last run",
                  value: `${((data?.run?.unscorableRate ?? 0) * 100).toFixed(1)}%`,
                },
              ].map((stat, i) => (
                <div
                  key={stat.label}
                  className="glass glass-hover rise p-6"
                  style={{ "--delay": `${160 + i * 70}ms` } as React.CSSProperties}
                >
                  <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                    {stat.label}
                  </dt>
                  <dd className="mt-3 font-mono text-3xl font-semibold">{stat.value}</dd>
                </div>
              ))}
            </dl>

            <section
              className="glass rise mt-14 p-8"
              style={{ "--delay": "360ms" } as React.CSSProperties}
            >
              <h2 className="text-xl font-bold tracking-tight">
                How to read this page
              </h2>
              <div className="mt-5 grid gap-7 md:grid-cols-3">
                <div>
                  <p className="text-sm font-semibold">Every answer is checked by code</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    No AI grades these. Each question has a handful of
                    yes-or-no checks — is it valid JSON, does it match the
                    schema, is the total exactly right. The score is simply the
                    fraction that passed, so{" "}
                    <span className="font-mono">1.000</span> means every check
                    passed and <span className="font-mono">0.667</span> means
                    two of three did.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Flat is the good result</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    These models are pinned — their weights cannot change. A
                    flat line means the model is behaving today exactly as it
                    did last week. This page is watching for the moment that
                    stops being true.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">A drop is not a bad model</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">
                    It means behaviour changed. A model that starts wrapping
                    its JSON in a code fence still gives the right answer, but
                    breaks every parser reading it. That is the kind of silent
                    change this exists to catch.
                  </p>
                </div>
              </div>
            </section>

            <h2
              className="rise mt-14 text-xl font-bold tracking-tight"
              style={{ "--delay": "380ms" } as React.CSSProperties}
            >
              Scores by case
            </h2>
            <p
              className="rise mt-2 max-w-2xl text-sm leading-relaxed text-ink-2"
              style={{ "--delay": "380ms" } as React.CSSProperties}
            >
              One row per question, per model. The line shows that
              question&rsquo;s score over the last{" "}
              {runs > 40 ? 40 : runs} runs. Its vertical scale is fixed at
              0.7&ndash;1.0 rather than auto-fitted, so a flat series genuinely
              looks flat instead of being magnified into noise.
            </p>

            {byTarget.size === 0 ? (
              <div className="glass rise mt-6 p-10 text-center text-ink-2">
                No scored runs yet. The first scheduled run will populate this.
              </div>
            ) : (
              <div
                className="glass rise mt-6 overflow-x-auto"
                style={{ "--delay": "440ms" } as React.CSSProperties}
              >
                <table className="w-full min-w-[40rem] text-left">
                  <thead>
                    <tr className="border-b border-rule">
                      {["What it tests", "Trend over runs", "Latest score", "Answers"].map((h) => (
                        <th
                          key={h}
                          scope="col"
                          className="px-6 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...byTarget.entries()].map(([label, series]) => (
                      <Fragment key={label}>
                        <tr>
                          <td
                            colSpan={4}
                            className="border-b border-rule bg-sage-tint/50 px-6 py-3"
                          >
                            <span className="font-mono text-sm font-semibold text-sage-deep">
                              {label}
                            </span>
                            <span className="ml-2 text-xs text-ink-2">
                              {series[0].targetRole === "control"
                                ? "pinned weights — should not move"
                                : series[0].targetRole}
                            </span>
                          </td>
                        </tr>
                        {series.map((s, i) => (
                          <tr
                            key={`${label}-${s.caseKey}`}
                            className="border-b border-rule last:border-0"
                          >
                            <td className="max-w-md px-6 py-5">
                              <p className="text-sm leading-relaxed text-ink">
                                {s.caseDescription || s.caseKey}
                              </p>
                              <p className="mt-1.5 font-mono text-xs text-ink-3">
                                {s.caseKey} · {s.skill}
                              </p>
                            </td>
                            <td className="px-6 py-5">
                              <Sparkline values={s.values} delayMs={560 + i * 110} />
                              <p className="mt-1 text-xs text-ink-3">
                                {s.values.length} run{s.values.length === 1 ? "" : "s"}
                              </p>
                            </td>
                            <td className="px-6 py-5">
                              <p className="font-mono text-sm font-semibold">
                                {s.latest.toFixed(3)}
                              </p>
                              {s.assertionCount > 0 && (
                                <p className="mt-1 text-xs text-ink-2">
                                  {Math.round(s.latest * s.assertionCount)} of{" "}
                                  {s.assertionCount} checks passed
                                </p>
                              )}
                            </td>
                            <td className="px-6 py-5 font-mono text-sm text-ink-2">{s.n}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </Canvas>
  );
}
