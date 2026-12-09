import type { Metadata } from "next";
import { DocHeader, H2, P, Lede, Code, Callout, References } from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "Parameters",
  description:
    "Every threshold the detector uses, its current value, the reasoning behind it, and the full history of changes to it.",
};

const PARAMS = [
  { name: "baseline_window", value: "14 runs", why: "Long enough to estimate variance, short enough to follow genuine change. Degraded runs are excluded from the window, not counted as zero." },
  { name: "min_baseline", value: "3 runs", why: "Not a rule of thumb. A permutation test over 3 current and B baseline values has C(3+B,3) arrangements, so the smallest p-value it can produce is 1/C. At one baseline run that floor is 0.050, at two it is 0.012, and the correction threshold at rank one is 0.011. Below three runs the test cannot reject however stark the change — it would report no drift with certainty. A series under this minimum abstains instead, because a gate that can only return one answer looks like evidence and is not." },
  { name: "samples_per_case", value: "k = 3", why: "The minimum that yields a within-run variance estimate. Raised per-skill where variance is high; reduced to 1 on quota-constrained targets, which is published per target." },
  { name: "effect_floor", value: "0.05 absolute mean", why: "Below this nobody changes what they ship. Significance says a change is real; this says it matters. Both gates must pass." },
  { name: "fdr_q", value: "0.10", why: "More tolerant than 0.05 because the confirmation gate catches the remainder. Controls expected proportion of spurious events among reported ones." },
  { name: "confirmation_runs", value: "2 consecutive", why: "The single largest reduction in false alarms available, at the cost of one day of detection latency." },
  { name: "degraded_threshold", value: "unscorable > 10%", why: "Above this the target's run is excluded from both baseline and test. Provider trouble is not model drift. Applied at analyse time rather than during the run, because the run writes its degraded flag before scoring has happened and so can only see failed CALLS — a response that arrived and was then truncated at max_tokens is a successful call and an unscorable score, which is precisely the case this threshold is for. The run-time flag still stands on its own for a dead model or an exhausted budget." },
  { name: "judge_agreement_gate", value: "0.85", why: "Below this, judged-skill events are suppressed for the run and the reason is published. Deterministic skills are unaffected." },
  { name: "cusum_k", value: "0.5 σ", why: "Reference value for the gradual-drift statistic — the size of shift the detector is tuned to find quickly." },
  { name: "cusum_h", value: "calibrated to ARL₀", why: "Not set analytically. Chosen empirically so the detector runs quietly over historical quiet periods, because Gaussian-derived thresholds under-control false alarms when the noise is misspecified." },
  { name: "resolve_after", value: "3 consecutive runs", why: "Inside the band for three runs before an open event auto-resolves. Asymmetric with confirmation on purpose: slow to open, slower to close." },
  { name: "budget_scale", value: "0.70 of published limit", why: "Per-provider daily budget ceiling. Leaves headroom for retries and for raising k on a noisy skill without re-architecting." },
];

export default function Parameters() {
  return (
    <article>
      <DocHeader
        eyebrow="Reference"
        title="Parameters"
        lead="Every threshold the detector uses, in one table, with the reasoning attached. Changing any of these invalidates historical comparisons, so each change is dated and published below."
      />

      <Lede>
        A monitoring tool whose thresholds are tuned quietly until the alerts
        look reasonable is not measuring anything. It is reporting the opinion
        of whoever last adjusted it.
      </Lede>

      <H2 id="values">Current values</H2>

      <div className="card mt-7 overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead>
            <tr className="border-b border-rule">
              <th scope="col" className="px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">Parameter</th>
              <th scope="col" className="px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">Value</th>
              <th scope="col" className="px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">Reasoning</th>
            </tr>
          </thead>
          <tbody>
            {PARAMS.map((p) => (
              <tr key={p.name} className="border-b border-rule last:border-0 align-top">
                <td className="px-5 py-4 font-mono text-ink">{p.name}</td>
                <td className="px-5 py-4 font-mono whitespace-nowrap text-ink">{p.value}</td>
                <td className="px-5 py-4 leading-relaxed text-ink-2">{p.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <H2 id="where">Where these live</H2>
      <P>
        In <Code>config/detector.yaml</Code>, versioned in the repository, not
        in environment variables. A threshold is a reviewable decision, not a
        deployment detail. Secrets go in the environment; judgement goes in git.
      </P>

      <H2 id="calibration">What the false-alarm claim rests on</H2>
      <P>
        The published average run length to false alarm is measured, not
        derived. The detector is run over historical quiet periods and over
        replay fixtures with no injected change, and the thresholds are set so
        the observed quiet-period alarm rate hits the target. This sidesteps the
        distributional assumptions that would otherwise be doing the work.
      </P>

      <Callout tone="sage" title="Change log">
        No changes yet — these are the launch values, and the first measured
        ARL₀ will be published here once fourteen runs of history exist. Every
        subsequent change will be listed with its date, the old and new value,
        the reason, and which series it invalidates for comparison.
      </Callout>

      <References
        items={[
          { title: "Risk Analysis of Change-Point Detection under Misspecified Noise", href: "https://github.com/aikyaa/cpd-risk-analysis", note: "on why thresholds are calibrated empirically here" },
          { title: "Controlling the False Discovery Rate", href: "https://www.jstor.org/stable/2346101", note: "Benjamini & Hochberg, 1995" },
        ]}
      />
    </article>
  );
}
