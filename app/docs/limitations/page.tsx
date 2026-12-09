import type { Metadata } from "next";
import { DocHeader, H2, P, Lede, UL, LI, Callout } from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "Limitations",
  description:
    "What Canary cannot tell you, stated plainly, because a monitoring tool that overstates its reach is worse than none.",
};

export default function Limitations() {
  return (
    <article>
      <DocHeader
        eyebrow="Reference"
        title="Limitations"
        lead="A monitoring tool that overstates what it knows is worse than no tool, because people act on it. These are the things Canary cannot do, in the order they are most likely to matter to you."
      />

      <H2 id="why">It cannot tell you why</H2>
      <P>
        A score drop is equally consistent with a model swap behind an alias, a
        quantisation change, a serving-stack update, a system-prompt change on
        the provider side, or a safety-filter adjustment. The control group
        narrows the cause to a category — model-side, host-side, or our own
        harness — and stops there. Anything more specific would be a guess
        presented as a measurement.
      </P>

      <H2 id="better">It cannot tell you whether the change is bad</H2>
      <P>
        Canary measures movement against a baseline, not quality in the
        abstract. A model that becomes more willing to refuse an ambiguous
        request scores lower on <code className="font-mono">refusal_boundary</code>{" "}
        and may well be better for it. The direction of a score is not a verdict.
      </P>

      <H2 id="leaderboard">It is not a leaderboard</H2>
      <Lede>
        Cross-model score comparisons on a corpus this size are meaningless, and
        comparing a Canary score to a published benchmark number is worse than
        meaningless.
      </Lede>
      <P>
        The corpus is small and deliberately biased towards things that break
        quietly rather than towards coverage. The only valid comparison is a
        target against its own past.
      </P>

      <H2 id="power">Statistical power varies by target</H2>
      <P>
        Free-tier quotas differ enormously between providers. Some targets run
        the full corpus at k=3 every night; others run a reduced subset at k=1
        because their daily request cap does not permit more. A target with
        fewer samples has a higher noise floor and will only detect larger
        changes.
      </P>
      <P>
        The sample count and corpus subset for each target are published beside
        its results. A quiet row on a quota-constrained target means
        &ldquo;nothing large enough to detect&rdquo;, not &ldquo;nothing
        happened&rdquo;.
      </P>

      <H2 id="reproduce">Results are not reproducible by re-running</H2>
      <P>
        Every number can be recomputed exactly from the stored samples. No
        number can be reproduced by calling the provider again, because hosted
        inference is not deterministic and the batch your request lands in is
        not something anyone outside the provider controls.
      </P>

      <H2 id="blind">The corpus has blind spots by construction</H2>
      <UL>
        <LI>
          Six skills do not cover what a model does. Drift in reasoning quality,
          multilingual behaviour, long-horizon coherence or code generation
          would not be detected.
        </LI>
        <LI>
          Short prompts dominate, because long-context cases exceed free-tier
          per-minute token limits.
        </LI>
        <LI>
          Judged skills would carry the judge&rsquo;s biases on top of their
          own uncertainty, which is why no skill in the current corpus uses
          one. Every score on the dashboard comes from a deterministic
          scorer.
        </LI>
      </UL>

      <H2 id="latency">Detection takes two nights</H2>
      <P>
        The confirmation gate means a real change is reported roughly 24 to 48
        hours after it happens. That is a deliberate trade: the alternative is
        same-day alerting with a false-alarm rate high enough that the alerts
        get ignored.
      </P>

      <Callout tone="drift" title="If you need something this cannot give you">
        For production assurance you want evals on your own prompts, not these.
        The architecture here is open and the corpus format is documented
        precisely so it can be forked and pointed at the cases that matter to
        you, with your own API key and your own thresholds.
      </Callout>
    </article>
  );
}
