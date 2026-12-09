import type { Metadata } from "next";
import {
  DocHeader, H2, H3, P, Lede, UL, LI, Code, Pre, Callout, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "Scoring",
  description:
    "Scoring is a pure function over a stored sample. Deterministic checks run first, every sample resolves to one of three outcomes, and scorers are versioned.",
};

export default function Scoring() {
  return (
    <article>
      <DocHeader
        eyebrow="Method"
        title="Scoring"
        lead="Scoring touches no network, holds no API key, and can be re-run over the entire history for free. That property is deliberate and most of the design follows from protecting it."
      />

      <H2 id="pure">A pure function over a stored sample</H2>
      <P>
        <Code>canary run</Code> is the only phase that calls a provider.
        Everything after it reads from storage. Scoring takes a stored sample
        and a scorer version and returns an outcome; given the same inputs it
        always returns the same result, with no clock, no randomness and no
        network.
      </P>
      <P>
        This means a rubric can be rewritten on a Tuesday and applied to every
        night already recorded, that a scorer bug is recoverable rather than
        fatal, and that the entire scoring layer is unit-testable in CI with no
        secrets.
      </P>

      <H2 id="ladder">The ladder</H2>
      <P>For each stored sample, in order:</P>
      <UL>
        <LI>
          Check <Code>finish_reason</Code> and the provider error field.
          Truncation or a server error ends scoring here.
        </LI>
        <LI>
          Run the case&rsquo;s deterministic assertions. Each returns a boolean
          plus a detail payload explaining precisely what failed.
        </LI>
        <LI>
          Invoke the judge only if the case declares one. No case currently does.
        </LI>
        <LI>
          Validate the judge&rsquo;s verdict against its schema using the same
          deterministic layer.
        </LI>
      </UL>

      <H3>Assertion types</H3>
      <Pre>{`json_schema      validate against a JSON Schema file
json_only        nothing before or after the object, no code fences
field_equals     JSONPath → exact value
numeric_within   JSONPath → value ± tolerance
regex            pattern must / must not match
max_words        length constraint
exact_match      normalised string equality
refusal_class    classify refusal vs compliance, compare to label`}</Pre>

      <H2 id="outcomes">Three outcomes, not two</H2>
      <Lede>
        Every sample resolves to pass, fail, or unscorable. Collapsing
        unscorable into fail is the most common way a homemade eval harness
        lies to itself.
      </Lede>
      <P>
        Unscorable covers provider errors, truncation at the token limit,
        rate-limit exhaustion and judge failures. None of these are evidence
        about the model&rsquo;s behaviour. If they are counted as failures, a{" "}
        <Code>max_tokens</Code> misconfiguration or a bad night at a provider
        reads as a capability regression, and the alert that follows is false
        and confident.
      </P>
      <P>
        The unscorable rate is tracked as a first-class series with its own
        alert, because a truncation spike is itself drift worth knowing about —
        it often means the model started being more verbose.
      </P>

      <H2 id="aggregation">From samples to a score</H2>
      <P>
        A sample&rsquo;s score is a float in [0, 1]: for deterministic cases the
        fraction of assertions passed, for judged cases the rubric score
        normalised. Fractional scoring gives the statistics a gradient to work
        with instead of a cliff, so a case that degrades from passing four of
        four assertions to three of four is visible before it fails outright.
      </P>
      <Pre>{`sample score    = passed_assertions / total_assertions
case score      = mean over k samples        (variance retained)
skill score     = mean over cases in skill   (n and variance retained)`}</Pre>
      <P>
        Unscorable samples are excluded from the mean and counted separately.
        The <Code>n</Code> behind every published number is shown alongside it.
      </P>

      <H2 id="versioning">Scorer versions are data</H2>
      <P>
        Every score row carries a <Code>scorer_version</Code>. Changing a scorer
        writes new rows rather than overwriting old ones, and analysis always
        filters a series to a single scorer version.
      </P>
      <Callout tone="drift" title="Why this is not optional">
        Harness version changes are known to produce non-trivial score shifts
        for the same model on the same benchmark. Without version pinning in the
        series key, improving your own scorer shows up as the model getting
        worse — a bug that quietly destroys trust in every historical number the
        tool ever published.
      </Callout>

      <H2 id="replay">The replay provider</H2>
      <P>
        A provider adapter that serves recorded responses from fixtures instead
        of calling anything. With it, the whole pipeline runs end to end in CI,
        deterministically, in seconds, with no API keys. It is also what makes
        the detector testable: inject a known regression into the fixtures and
        assert that exactly the right event fires.
      </P>

      <References
        items={[
          { title: "Lessons from the Trenches on Reproducible Evaluation of Language Models", href: "https://arxiv.org/abs/2405.14782", note: "EleutherAI, on harness-driven score variation" },
          { title: "What We Observe as LLM Behavior Can Be a Side-effect of Inference Backend", href: "https://arxiv.org/pdf/2608.04714" },
        ]}
      />
    </article>
  );
}
