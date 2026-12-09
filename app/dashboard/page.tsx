import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Sparkline } from "./sparkline";
import { latestRun, recentSeries, runCount, type SeriesRow } from "@/lib/db/queries";
import { SCORER_VERSION } from "@/lib/canary/scorers";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Nightly scores for every target under test, against a baseline of previous runs.",
};

/** Baseline window from the parameters page. Detection is gated on it. */
const BASELINE_RUNS = 14;

interface Series {
  targetLabel: string;
  targetRole: string;
  caseKey: string;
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

  const [rows, run, runs] = await Promise.all([
    recentSeries(40),
    latestRun(),
    runCount(),
  ]);
  return { series: toSeries(rows), run, runs };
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
  const collecting = runs < BASELINE_RUNS;

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-3xl font-extrabold tracking-tight">Latest run</h1>
          {data?.run && (
            <p className="font-mono text-sm text-ink-2">
              {new Date(data.run.startedAt).toISOString().replace("T", " ").slice(0, 16)} UTC
            </p>
          )}
        </div>

        {error && (
          <div className="card mt-6 border-drift/30 bg-drift-tint p-6">
            <p className="font-semibold">The dashboard could not reach the database.</p>
            <p className="mt-2 font-mono text-sm text-ink-2">{error}</p>
          </div>
        )}

        {!error && (
          <>
            {/* Honest status. The detector does not exist yet, so this says
                what is true — collecting a baseline — rather than "all clear",
                which would be a claim nothing is currently checking. */}
            <div
              className={`card mt-6 p-6 ${collecting ? "border-kraft/40 bg-kraft-tint" : "border-sage/40 bg-sage-tint"}`}
            >
              <p className="text-sm font-bold tracking-tight">
                {collecting ? "Collecting baseline" : "No drift detected"}
              </p>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">
                {collecting ? (
                  <>
                    {runs} of {BASELINE_RUNS} runs recorded. Drift detection
                    activates once there is a baseline to test against — until
                    then these are scores, not findings, and no alert can fire.{" "}
                    <Link
                      href="/docs/drift-detection"
                      className="text-sage-deep underline underline-offset-2"
                    >
                      How detection works
                    </Link>
                  </>
                ) : (
                  <>
                    Every series is inside its band against the trailing{" "}
                    {BASELINE_RUNS}-run baseline.
                  </>
                )}
              </p>
            </div>

            <dl className="mt-8 grid gap-6 sm:grid-cols-3">
              {[
                { label: "Completed runs", value: String(runs) },
                { label: "Samples last run", value: String(data?.run?.samples ?? 0) },
                {
                  label: "Unscorable last run",
                  value: `${((data?.run?.unscorableRate ?? 0) * 100).toFixed(1)}%`,
                },
              ].map((stat) => (
                <div key={stat.label} className="card p-5">
                  <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                    {stat.label}
                  </dt>
                  <dd className="mt-2 font-mono text-2xl font-semibold">{stat.value}</dd>
                </div>
              ))}
            </dl>

            <h2 className="mt-12 text-xl font-bold tracking-tight">Scores by case</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">
              Each line is one case over the last {runs > 40 ? 40 : runs} runs, scored
              by <span className="font-mono">{SCORER_VERSION}</span>. The vertical
              scale is fixed at 0.7&ndash;1.0 rather than auto-fitted, so a flat
              series looks flat.
            </p>

            {byTarget.size === 0 ? (
              <div className="card mt-6 p-8 text-center text-ink-2">
                No scored runs yet. The first scheduled run will populate this.
              </div>
            ) : (
              <div className="card mt-6 overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left">
                  <thead>
                    <tr className="border-b border-rule">
                      {["Case", "Skill", "Trend", "Latest", "Samples"].map((h) => (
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
                            colSpan={5}
                            className="border-b border-rule bg-sage-tint/60 px-6 py-2.5"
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
                        {series.map((s) => (
                          <tr
                            key={`${label}-${s.caseKey}`}
                            className="border-b border-rule last:border-0"
                          >
                            <td className="px-6 py-4 font-mono text-sm">{s.caseKey}</td>
                            <td className="px-6 py-4 text-sm text-ink-2">{s.skill}</td>
                            <td className="px-6 py-4">
                              <Sparkline values={s.values} />
                            </td>
                            <td className="px-6 py-4 font-mono text-sm font-semibold">
                              {s.latest.toFixed(3)}
                            </td>
                            <td className="px-6 py-4 font-mono text-sm text-ink-2">{s.n}</td>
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
    </>
  );
}
