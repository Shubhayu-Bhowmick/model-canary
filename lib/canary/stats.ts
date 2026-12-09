/**
 * The detector's statistics. Pure, and deterministic by construction.
 *
 * The permutation test uses a seeded generator rather than Math.random, so
 * the same stored samples always produce the same p-value. A project whose
 * argument is that hosted inference is not reproducible should not ship a
 * detector that gives a different answer each time it runs.
 */

export function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Sample variance (n-1). With fewer than two values there is nothing to estimate. */
export function variance(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
}

export function stdDev(xs: number[]): number {
  return Math.sqrt(variance(xs));
}

/** Deterministic PRNG, so the detector's output depends only on its input. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Two-sided permutation test on the difference in means.
 *
 * Chosen over a t-test because scores are bounded in [0,1], cluster hard at
 * the ends, and arrive in small groups — the normality assumption does not
 * hold, and in change detection generally, thresholds derived from a Gaussian
 * model have been shown to produce far more false alarms than intended when
 * the noise is misspecified.
 *
 * Resampling assumes nothing about the distribution's shape and costs
 * milliseconds at this data size.
 */
export function permutationTest(
  current: number[],
  baseline: number[],
  iterations = 10_000,
  seed = 0x5eed,
): number {
  if (current.length === 0 || baseline.length === 0) return 1;

  const observed = Math.abs(mean(current) - mean(baseline));
  // Perfectly flat on both sides and identical: no difference to find.
  if (observed === 0) return 1;

  const pooled = [...current, ...baseline];
  const nCurrent = current.length;
  const rng = mulberry32(seed);
  let atLeastAsExtreme = 0;

  for (let i = 0; i < iterations; i++) {
    for (let j = pooled.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [pooled[j], pooled[k]] = [pooled[k], pooled[j]];
    }
    const a = pooled.slice(0, nCurrent);
    const b = pooled.slice(nCurrent);
    if (Math.abs(mean(a) - mean(b)) >= observed - 1e-12) atLeastAsExtreme++;
  }

  // +1 on both sides: the observed arrangement is itself one of the possible
  // ones, and it stops the test ever reporting an impossible p of exactly 0.
  return (atLeastAsExtreme + 1) / (iterations + 1);
}

/**
 * Benjamini-Hochberg step-up.
 *
 * Six skills across five targets is thirty tests a night. At a naive 0.05
 * that is one or two false alarms every night, forever, and the tool gets
 * muted within a week. Controlling the false discovery rate — the expected
 * proportion of reported events that are spurious — is the right error rate
 * when the goal is discovery, and it is far more powerful than Bonferroni.
 *
 * Caveat we do not hide: BH provably controls FDR for independent tests, and
 * still does under positive regression dependency. These tests are not
 * independent — skills on one target share a model, a run and a harness. That
 * dependence is plausibly positive but we do not assume it, which is why the
 * false-alarm claim rests on measured quiet-period behaviour rather than on
 * the theorem.
 */
export function benjaminiHochberg(
  pValues: number[],
  q: number,
): { rejected: boolean[]; qValues: number[] } {
  const m = pValues.length;
  const rejected = new Array<boolean>(m).fill(false);
  const qValues = new Array<number>(m).fill(1);
  if (m === 0) return { rejected, qValues };

  const order = pValues
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p - b.p);

  // Adjusted p-values, enforced monotone from the largest downwards.
  let runningMin = 1;
  for (let rank = m; rank >= 1; rank--) {
    const { p, i } = order[rank - 1];
    runningMin = Math.min(runningMin, (p * m) / rank);
    qValues[i] = Math.min(1, runningMin);
  }

  let cutoff = 0;
  for (let rank = 1; rank <= m; rank++) {
    if (order[rank - 1].p <= (rank / m) * q) cutoff = rank;
  }
  for (let rank = 1; rank <= cutoff; rank++) rejected[order[rank - 1].i] = true;

  return { rejected, qValues };
}

/**
 * Standardised mean difference, with the guard this project demonstrably
 * needs: every control series currently has a variance of exactly zero.
 *
 * Cohen's d divides by the pooled standard deviation. At zero that is
 * undefined, and in JavaScript it silently returns Infinity or NaN rather
 * than failing — so the first time a perfect control drops one sample, an
 * unguarded detector either throws or reports an infinite effect.
 *
 * A zero-variance baseline that moves at all IS maximally surprising, so the
 * guard floors the denominator rather than discarding the result. The
 * absolute delta is returned alongside, and the effect floor is applied to
 * that, so the decision never rests on a standardisation that was not
 * meaningful.
 */
export function effectSize(
  current: number[],
  baseline: number[],
  minSd = 0.01,
): { d: number; delta: number; pooledSd: number; degenerate: boolean } {
  const delta = mean(current) - mean(baseline);
  const nA = current.length;
  const nB = baseline.length;

  const pooledSd =
    nA + nB < 3
      ? 0
      : Math.sqrt(
          ((nA - 1) * variance(current) + (nB - 1) * variance(baseline)) /
            Math.max(nA + nB - 2, 1),
        );

  const degenerate = pooledSd < minSd;
  return {
    d: delta / Math.max(pooledSd, minSd),
    delta,
    pooledSd,
    degenerate,
  };
}

/**
 * Two-sided CUSUM over standardised residuals.
 *
 * A run-versus-window test catches steps and misses slopes. A model losing
 * half a point a week for two months never trips a pairwise comparison and
 * has lost four points by the time anyone notices. CUSUM accumulates small
 * persistent deviations, and is theoretically optimal for minimum detection
 * delay at a fixed false-alarm rate.
 *
 * `k` is the reference value — the shift size, in standard deviations, the
 * chart is tuned to find quickly. `h` is the decision threshold.
 */
export function cusum(
  values: number[],
  refMean: number,
  refSd: number,
  k: number,
  h: number,
  minSd = 0.01,
): { high: number; low: number; alarm: "up" | "down" | null } {
  const sd = Math.max(refSd, minSd);
  let high = 0;
  let low = 0;

  for (const x of values) {
    const z = (x - refMean) / sd;
    high = Math.max(0, high + z - k);
    low = Math.max(0, low - z - k);
  }

  return {
    high,
    low,
    alarm: high > h ? "up" : low > h ? "down" : null,
  };
}
