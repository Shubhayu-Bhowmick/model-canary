import { benjaminiHochberg, cusum, effectSize, mean, permutationTest, stdDev } from "./stats";

/**
 * The decision, extracted from the database plumbing so it can be tested.
 *
 * Given each series' current and baseline samples, decide which ones to
 * report. `canary analyze` is this function plus I/O — which means the part
 * that can be wrong in a way nobody notices is the part under test.
 */

export interface SeriesInput {
  key: string;
  role: string;
  current: number[];
  baseline: number[];
  /** Per-run means for the baseline window, oldest first. For CUSUM. */
  trailingMeans: number[];
}

export interface DetectorParams {
  effectFloor: number;
  fdrQ: number;
  cusumK: number;
  cusumH: number;
  minStdDev: number;
  permutations: number;
}

export interface Verdict {
  key: string;
  role: string;
  p: number;
  q: number;
  /** The larger of the two comparisons below — what the gate is applied to. */
  delta: number;
  /** Against the whole trailing window. Understates gradual drift. */
  windowDelta: number;
  /** Against the in-control reference period. Honest for slopes. */
  referenceDelta: number;
  d: number;
  degenerate: boolean;
  significant: boolean;
  cusumAlarm: "up" | "down" | null;
  flagged: boolean;
}

export function detect(
  inputs: SeriesInput[],
  params: DetectorParams,
): { verdicts: Verdict[]; flagged: Verdict[]; controlMoved: boolean } {
  const stage = inputs.map((s) => {
    const p = permutationTest(s.current, s.baseline, params.permutations);
    const effect = effectSize(s.current, s.baseline, params.minStdDev);
    /*
     * CUSUM must run against the OLDEST part of the window, not the whole of
     * it.
     *
     * Slow drift contaminates its own baseline: a trailing window walks along
     * with the decline, so the window mean sits in the middle of the slope and
     * the residuals straddle zero. The statistic then never accumulates and
     * the exact failure CUSUM exists to catch slips past it. Caught by the
     * injected-slope test, which failed until the reference was split out.
     *
     * So the earliest third is treated as the in-control reference and the
     * statistic accumulates over everything after it.
     */
    const history = [...s.trailingMeans, mean(s.current)];
    const split = Math.max(3, Math.floor(history.length / 3));
    const reference = history.slice(0, split);
    const recent = history.slice(split);

    const drift =
      recent.length === 0
        ? { high: 0, low: 0, alarm: null as "up" | "down" | null }
        : cusum(
            recent,
            mean(reference),
            stdDev(reference),
            params.cusumK,
            params.cusumH,
            params.minStdDev,
          );
    /*
     * Gradual drift understates itself TWICE against a trailing window: once
     * in the test statistic, and again in the effect size. A model that has
     * genuinely fallen 0.080 measures as 0.041 against a baseline the decline
     * has already dragged down with it — and is then gated out by an effect
     * floor of 0.050.
     *
     * So when CUSUM is what fired, the effect is measured from the in-control
     * reference rather than from the contaminated window. The gate uses
     * whichever comparison shows the larger movement, because that is the
     * honest answer to "how far has this actually moved".
     */
    const referenceDelta = mean(s.current) - mean(reference);

    return { s, p, effect, drift, referenceDelta };
  });

  // Across the whole run's family of tests, not per series. Thirty tests a
  // night at a naive 0.05 produces one or two false alarms every night.
  const { rejected, qValues } = benjaminiHochberg(
    stage.map((r) => r.p),
    params.fdrQ,
  );

  const verdicts: Verdict[] = stage.map((r, i) => {
    const significant = rejected[i];

    const windowDelta = r.effect.delta;
    const gateDelta =
      r.drift.alarm !== null &&
      Math.abs(r.referenceDelta) > Math.abs(windowDelta)
        ? r.referenceDelta
        : windowDelta;

    // Both gates: significance says the change is real, the effect floor says
    // it matters. A CUSUM alarm counts on its own, because a slope is
    // precisely what a run-versus-window comparison is blind to.
    const flagged =
      (significant || r.drift.alarm !== null) &&
      Math.abs(gateDelta) >= params.effectFloor;

    return {
      key: r.s.key,
      role: r.s.role,
      p: r.p,
      q: qValues[i],
      delta: gateDelta,
      windowDelta,
      referenceDelta: r.referenceDelta,
      d: r.effect.d,
      degenerate: r.effect.degenerate,
      significant,
      cusumAlarm: r.drift.alarm,
      flagged,
    };
  });

  const flagged = verdicts.filter((v) => v.flagged);
  return {
    verdicts,
    flagged,
    controlMoved: flagged.some(
      (v) => v.role === "control" || v.role === "replica",
    ),
  };
}
