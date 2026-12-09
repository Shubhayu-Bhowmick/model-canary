import type { Metadata } from "next";
import {
  DocHeader, H2, H3, P, Lede, UL, LI, Code, Pre, Callout, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "The judge",
  description:
    "Using a model to grade a model is a measurement instrument with documented biases. Here is how Canary constrains it and how it is calibrated.",
};

export default function Judge() {
  return (
    <article>
      <DocHeader
        eyebrow="Method"
        title="The judge"
        lead="Grading a model with another model is a last resort, not a default. This page is the design Canary would use if it needed one. It does not yet need one, and has not built it."
      />

      <Callout tone="drift" title="Specified, not built">
        No judge runs in Canary today. Every score on the dashboard comes from
        a deterministic scorer — schema validation, exact match, numeric
        tolerance, format constraints — and the current corpus contains no
        case that declares a judge. The <Code>judge_calibration</Code> table
        exists and is empty.
        <br />
        <br />
        This page is kept because the design is the point: it records what
        would have to be true before a judged score could be trusted, and the
        calibration gate that would have to pass before one was published.
        Everything below is written as a specification. None of it is a
        description of running code, and the rest of this site is careful not
        to imply otherwise.
      </Callout>

      <H2 id="why-last">Why it is a last resort</H2>
      <P>
        An LLM judge is itself a model subject to drift, which means it can move
        underneath the thing it is measuring. If the judge shifts, every judged
        score shifts at once and looks like a fleet-wide regression. A ruler
        that changes length is worse than no ruler, because it produces
        confident wrong numbers instead of obvious gaps.
      </P>
      <P>
        So Canary uses deterministic checks wherever a parser can decide the
        question — schema validation, exact match, numeric tolerance, format
        constraints — and reaches for a judge only where none can. The skill
        that would need one is <Code>summarization_faithfulness</Code>, where
        the question is whether a claim is supported by a source text. It is
        not in the corpus yet, which is why no judge runs.
      </P>

      <H2 id="biases">The documented biases</H2>
      <P>
        These are not hypothetical. Each has been measured repeatedly across the
        LLM-as-a-judge literature:
      </P>
      <UL>
        <LI>
          <strong className="font-semibold text-ink">Position bias.</strong>{" "}
          Judges favour candidates by their position in the prompt; reversing
          the order of two responses can reverse the verdict.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Verbosity bias.</strong>{" "}
          Longer answers score higher at equal quality. In some evaluations
          verbosity is a stronger effect than position.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Self-preference.</strong>{" "}
          A judge favours text its own model produced.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Family preference.</strong>{" "}
          The effect extends past the exact model to its whole family, so
          avoiding the identical model is not sufficient.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Provenance and recency bias.</strong>{" "}
          Judges shift verdicts based on who they are told wrote the text,
          following a hierarchy from expert down to unknown, and favour
          responses labelled &ldquo;new&rdquo; over &ldquo;old&rdquo;.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Style bias.</strong>{" "}
          Formatting and tone shift verdicts independently of content, and in at
          least one systematic study style bias dominated all the others.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Prompt sensitivity.</strong>{" "}
          Switching a judge from a structured per-metric rubric to a free-form
          instruction has been measured to move alignment with ground truth by
          roughly 5–6 points — larger than the judge&rsquo;s own run-to-run
          stochasticity.
        </LI>
      </UL>

      <H2 id="constraints">How Canary constrains it</H2>

      <H3>1. Different family, pinned</H3>
      <P>
        The judge is drawn from a different model family than every subject in
        the roster, which addresses self-preference and family preference
        together. It is pinned to a fixed snapshot, never a floating alias,
        because a judge that updates silently invalidates the entire judged
        history.
      </P>

      <H3>2. Blind to provenance</H3>
      <P>
        The judge is never told which target produced the text it is grading,
        and no model name, provider name or run identifier appears in the judge
        prompt. Given that judges demonstrably shift on provenance cues, this is
        not a nicety.
      </P>

      <H3>3. Pointwise, not pairwise</H3>
      <P>
        Canary asks the judge to grade one response against a rubric and a
        source, not to pick a winner between two. Position bias needs two
        candidates in a prompt to act on; removing the comparison removes the
        bias rather than correcting for it afterwards.
      </P>

      <H3>4. Structured verdict, validated by code</H3>
      <P>
        The judge must return JSON matching a schema: a verdict enum, the
        specific unsupported spans, and a confidence. That output goes back
        through the same deterministic validator used everywhere else. A verdict
        that does not parse is <Code>unscorable</Code>, never a zero — scoring
        the judge&rsquo;s failure as the subject&rsquo;s failure is how a judge
        outage becomes a fake regression.
      </P>

      <Pre>{`{
  "verdict": "supported" | "unsupported" | "cannot_determine",
  "unsupported_spans": ["…"],
  "confidence": 0.0 – 1.0
}`}</Pre>

      <H3>5. The rubric is versioned content</H3>
      <P>
        Rubrics live in the repository and carry a version. Changing a rubric
        does not overwrite history; it mints a new scorer version, and the
        affected series is re-scored from stored samples so the comparison stays
        like-for-like.
      </P>

      <H2 id="calibration">Calibration, every single run</H2>
      <Lede>
        The judge is measured on every run against a small set of cases with
        human-assigned gold labels, and its agreement rate is published as a
        tracked series with its own alert.
      </Lede>
      <P>
        Agreement is reported as raw agreement alongside Cohen&rsquo;s kappa, so
        that a judge which achieves high agreement by always answering
        &ldquo;supported&rdquo; is visible as the degenerate case it is.
      </P>
      <P>
        If agreement falls below the gate, judged-skill alerts are suppressed
        for that run and the dashboard states the reason. The deterministic
        skills are unaffected and continue reporting, which is a further
        argument for keeping the judge&rsquo;s share of the corpus small.
      </P>

      <Callout tone="sage" title="The instrument gets measured">
        Most systems using an LLM judge treat its output as ground truth.
        Canary treats it as a reading from an instrument with known
        systematic error, calibrates it on every run, and publishes the
        calibration beside the results it produced.
      </Callout>

      <References
        items={[
          { title: "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", href: "https://arxiv.org/abs/2306.05685", note: "Zheng et al., the original position / verbosity / self-enhancement findings" },
          { title: "LLMs-as-Judges: A Comprehensive Survey on LLM-based Evaluation Methods", href: "https://arxiv.org/pdf/2412.05579" },
          { title: "Self-Preference Bias in LLM-as-a-Judge", href: "https://arxiv.org/pdf/2410.21819" },
          { title: "Judging the Judges: A Systematic Evaluation of Bias Mitigation Strategies in LLM-as-a-Judge Pipelines", href: "https://arxiv.org/html/2604.23178", note: "on style bias dominating" },
          { title: "The Silent Judge: Unacknowledged Shortcut Bias in LLM-as-a-Judge", href: "https://arxiv.org/html/2509.26072v1", note: "on provenance and recency effects" },
          { title: "Who Judges Matters: Measuring Family-Conditioned Preference in LLM-as-Judge Panels", href: "https://arxiv.org/pdf/2609.17857" },
        ]}
      />
    </article>
  );
}
