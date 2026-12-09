import Link from "next/link";
import type { Metadata } from "next";
import {
  DocHeader, H2, P, Lede, UL, LI, Code, Callout, Figures, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "What Canary measures",
  description:
    "Why a benchmark score measures the model and the harness together, and how holding the harness still makes a change in score attributable.",
};

export default function DocsIndex() {
  return (
    <article>
      <DocHeader
        eyebrow="Overview"
        title="What Canary measures"
        lead="A benchmark score is not a property of a model. It is a property of a model and the apparatus that measured it. Canary exists to hold the apparatus still."
      />

      <H2 id="premise">The premise</H2>
      <P>
        The usual way to compare language models is to run a benchmark and
        report a number. The trouble is that the number moves for reasons that
        have nothing to do with the model.
      </P>

      <Figures
        items={[
          { value: "4–10 pts", label: "Spread in the score for the same model on MMLU through three different public evaluation harnesses." },
          { value: ">20%", label: "Variation attributable to prompt wording alone, reported by the lm-evaluation-harness maintainers after three years of maintaining it." },
          { value: "76 pts", label: "Accuracy difference produced by subtle prompt-formatting changes — spacing, separators, capitalisation — in few-shot settings." },
        ]}
      />

      <P>
        A harness fixes five things that decide the number: the prompt template,
        the few-shot count, the output type, the metric, and how results are
        aggregated. Change any one and the same model on the same dataset scores
        differently. Even version changes within a single harness produce
        non-trivial score shifts for an unchanged model.
      </P>

      <Lede>
        So a score measures the combined system of model plus harness. Canary
        takes that seriously and inverts it: freeze the harness completely, and
        whatever moves afterwards is the model or its serving stack.
      </Lede>

      <H2 id="question">The question it answers</H2>
      <P>
        Canary runs one fixed, versioned corpus against a fixed roster of model
        endpoints every night, scores the outputs the same way every time, and
        asks a single question: <em>did anything move more than this system&rsquo;s
        own noise?</em>
      </P>
      <P>
        That question has a yes-or-no answer with a confidence attached. The
        more interesting part is the follow-up, which the control group answers:{" "}
        <em>did the model move, or did the measurement?</em>
      </P>

      <H2 id="pipeline">How a night runs</H2>
      <P>
        The pipeline is split into four phases with durable storage between each
        one. The split is the most consequential design decision in the system:
        only the first phase spends provider quota, so the other three can be
        re-run over the full history for free.
      </P>

      <UL>
        <LI>
          <Code>canary run</Code> — calls every target k times per case and
          stores the complete raw response, including the model identifier the
          API actually returned rather than the one requested.
        </LI>
        <LI>
          <Code>canary score</Code> — a pure function over stored samples. Runs
          deterministic checks first, invokes a judge only where no parser can
          decide. Touches no network and needs no API key.
        </LI>
        <LI>
          <Code>canary analyze</Code> — computes per-skill aggregates, compares
          them with a trailing baseline, and opens drift events that survive the
          statistical gates.
        </LI>
        <LI>
          <Code>canary report</Code> — turns surviving events into GitHub
          issues, deduplicated by event fingerprint, and resolves them when the
          series recovers.
        </LI>
      </UL>

      <Callout tone="sage" title="Why the split matters">
        A rubric change re-scores every night already recorded without spending
        a single API call, and a scorer bug becomes recoverable rather than
        fatal. The raw provider response is the source of truth; every number
        downstream is derived and rebuildable.
      </Callout>

      <H2 id="reading">How to read a result</H2>
      <P>
        A single cell on the dashboard is not a finding. The finding is the
        pattern across the roster on the same night:
      </P>
      <UL>
        <LI>
          <strong className="font-semibold text-ink">Subject moves, controls flat.</strong>{" "}
          A model-side or vendor-side change.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Everything moves together.</strong>{" "}
          The harness, the prompt template or the network path — not the model.
          Canary publishes these as harness-suspect and says so in the first
          line of the alert.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">One control moves, its replica does not.</strong>{" "}
          Identical weights diverged across two hosts, so the serving stack
          changed at one of them.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Judge agreement falls.</strong>{" "}
          The measuring instrument drifted, so every judged score is suspect.
          Judged alerts are suppressed for that run.
        </LI>
      </UL>

      <H2 id="next">Where to go next</H2>
      <P>
        The pages below give the full protocol. If you only read one, read{" "}
        <Link href="/docs/determinism" className="text-sage-deep underline underline-offset-2 hover:text-ink">
          determinism and noise
        </Link>
        , because it explains why this project reports confidence intervals
        instead of exact reproductions.
      </P>

      <References
        items={[
          { title: "Lessons from the Trenches on Reproducible Evaluation of Language Models", href: "https://arxiv.org/abs/2405.14782", note: "EleutherAI, on prompt-driven score variation" },
          { title: "Quantifying Language Models' Sensitivity to Spurious Features in Prompt Design", href: "https://arxiv.org/abs/2310.11324", note: "Sclar et al., on prompt formatting" },
          { title: "What We Observe as LLM Behavior Can Be a Side-effect of Inference Backend", href: "https://arxiv.org/pdf/2608.04714", note: "on harness version effects" },
        ]}
      />
    </article>
  );
}
