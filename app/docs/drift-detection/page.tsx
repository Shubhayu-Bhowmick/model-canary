import type { Metadata } from "next";
import {
  DocHeader, H2, H3, P, Lede, UL, LI, Code, Pre, Callout, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "Drift detection",
  description:
    "How Canary turns nightly scores into a small number of claims worth acting on: baselines, resampling tests, false discovery control and change-point detection.",
};

export default function DriftDetection() {
  return (
    <article>
      <DocHeader
        eyebrow="Method"
        title="Drift detection"
        lead="Most of the work here is not finding changes. It is refusing to report the ones that are noise, because a monitor that cries wolf is muted within a week and then detects nothing at all."
      />

      <H2 id="series">The unit of analysis</H2>
      <P>
        A series is keyed by target, skill, scorer version and corpus version.
        All four belong in the key. Mixing scorer versions inside one series
        means a scorer improvement shows up as a model regression — the same
        failure that makes harness version changes shift benchmark scores for
        unchanged models.
      </P>
      <Pre>{`series_key = (target_id, skill, scorer_version, corpus_version)
observation = { n, mean, variance, unscorable_rate }  per run`}</Pre>
      <P>
        Skills are the right granularity. A per-case alert is noise, because any
        single case can flip for reasons nobody should be woken for. A
        per-target alert is too coarse to act on, because it tells you something
        changed without telling you what.
      </P>

      <H2 id="baseline">Baseline</H2>
      <P>
        A trailing window of fourteen completed runs, excluding any run marked
        degraded for that target. The window supplies a mean and, more
        importantly, a variance — the noise floor that the k samples per case
        exist to estimate.
      </P>

      <H2 id="test">The test, and why it is not a t-test</H2>
      <P>
        Scores are bounded in [0, 1], heavily clustered at the ends, and arrive
        in small correlated groups. The normality assumption behind a t-test
        does not hold, and this is not a pedantic objection: in change detection
        generally, thresholds derived from a Gaussian model have been shown to
        produce up to 8.6× more false alarms than intended when the noise is
        misspecified.
      </P>
      <Lede>
        A detector calibrated on an assumption that does not hold is not
        conservative. It is confidently wrong, several times a night.
      </Lede>
      <P>
        Canary uses a permutation test on the per-sample scores of the latest
        run against the pooled baseline window. At this data size resampling
        costs milliseconds, assumes nothing about the distribution&rsquo;s shape,
        and is far easier to defend than a parametric approximation.
      </P>

      <H2 id="multiplicity">Multiple comparisons</H2>
      <P>
        Six skills across five targets is thirty hypothesis tests every night.
        At a naive threshold of 0.05 that produces roughly one or two false
        alarms per night, every night, forever.
      </P>
      <P>
        Canary controls the <em>false discovery rate</em> — the expected
        proportion of reported events that are spurious — rather than the
        family-wise error rate, using the Benjamini–Hochberg procedure across
        each night&rsquo;s family of tests. FDR control is the appropriate error
        rate when the goal is discovery rather than proof, and it is
        substantially more powerful than Bonferroni-style correction.
      </P>
      <Pre>{`order p-values ascending:  p(1) … p(m),  m = 30
find largest i where       p(i) ≤ (i / m) · q      q = 0.10
reject                     H(1) … H(i)`}</Pre>

      <Callout tone="kraft" title="A caveat we do not hide">
        Benjamini–Hochberg provably controls FDR for independent tests, and
        still does under positive regression dependency. Canary&rsquo;s tests are
        not independent: skills on the same target share a model, a run, a
        network path and a harness. That dependence is plausibly positive, but
        we do not assume it. The empirical calibration below is what the
        false-alarm claim actually rests on.
      </Callout>

      <H2 id="effect">Effect size floor</H2>
      <P>
        Statistical significance with enough samples will find movements nobody
        would act on. An absolute change in mean below the floor is never
        reported regardless of its p-value. Significance says a change is real;
        effect size says it matters. Both gates must pass.
      </P>

      <H2 id="gradual">Gradual drift</H2>
      <P>
        A run-versus-window comparison catches steps and misses slopes. A model
        that loses half a point a week for two months never trips a pairwise
        test and has lost four points by the time anyone notices.
      </P>
      <P>
        A CUSUM statistic over standardised residuals runs alongside the
        pairwise test. CUSUM is theoretically optimal in the sense of minimum
        detection delay at a fixed false-alarm rate, which makes it the right
        instrument for persistent small shifts.
      </P>

      <H2 id="calibration">Calibration: ARL, not vibes</H2>
      <P>
        Change detectors are characterised by two numbers: the{" "}
        <strong className="font-semibold text-ink">average run length to false alarm</strong>{" "}
        (ARL<sub>0</sub>, how long the detector runs quietly when nothing is
        happening) and the{" "}
        <strong className="font-semibold text-ink">expected detection delay</strong>{" "}
        (how long it takes to notice a real change). Lowering one raises the
        other; there is no setting that improves both.
      </P>
      <P>
        Canary calibrates empirically rather than analytically. The detector is
        run over historical quiet periods and over replay fixtures with no
        injected change, and the thresholds are set to hit a target ARL<sub>0</sub>.
        That sidesteps the distributional assumptions entirely, and it is the
        number published on the parameters page.
      </P>

      <H3>Injected-drift tests</H3>
      <P>
        The detector has its own test suite. A replay fixture set is taken, a
        known regression of a chosen size is injected into one skill on one
        target, and the test asserts that exactly one event fires, on the right
        series, with the controls staying quiet. A drift detector that has never
        been shown to detect drift is a decorative chart.
      </P>

      <H2 id="gates">Gates before an event is published</H2>
      <UL>
        <LI>
          <strong className="font-semibold text-ink">Confirmation.</strong> Two
          consecutive runs must agree. This trades one day of latency for the
          single largest reduction in false alarms available.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Degraded-run gate.</strong>{" "}
          If a target&rsquo;s unscorable rate exceeds its threshold, the run is
          excluded from both the baseline and the test. Provider trouble is not
          model drift.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Control gate.</strong> If a
          control moved significantly on the same night, the event is published
          as harness-suspect rather than model drift, and the alert says so in
          its first line.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Judge gate.</strong> If
          judge agreement against gold labels would fall below threshold, judged-skill
          events are suppressed for that run with the reason recorded.
        </LI>
      </UL>

      <H2 id="lifecycle">Event lifecycle</H2>
      <P>
        An event opens as <Code>watching</Code> on first detection and becomes{" "}
        <Code>confirmed</Code> on the second consecutive run, at which point a
        GitHub issue is opened. It auto-resolves once the series sits inside its
        band for three consecutive runs. The existing issue is updated rather
        than duplicated, keyed by a fingerprint of target, skill, scorer version
        and direction.
      </P>

      <References
        items={[
          { title: "Controlling the False Discovery Rate: a Practical and Powerful Approach to Multiple Testing", href: "https://www.jstor.org/stable/2346101", note: "Benjamini & Hochberg, 1995" },
          { title: "The Control of the False Discovery Rate in Multiple Testing Under Dependency", href: "https://projecteuclid.org/journals/annals-of-statistics/volume-29/issue-4/The-control-of-the-false-discovery-rate-in-multiple-testing/10.1214/aos/1013699998.full", note: "Benjamini & Yekutieli, 2001, on dependent tests" },
          { title: "Risk Analysis of Change-Point Detection under Misspecified Noise", href: "https://github.com/aikyaa/cpd-risk-analysis", note: "on Gaussian thresholds under-controlling false alarms" },
          { title: "Window-Limited CUSUM for Sequential Change Detection", href: "https://arxiv.org/pdf/2206.06777v1", note: "on CUSUM optimality and the delay/false-alarm tradeoff" },
        ]}
      />
    </article>
  );
}
