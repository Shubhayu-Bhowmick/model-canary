import type { Metadata } from "next";
import {
  DocHeader, H2, H3, P, Lede, UL, LI, Code, Pre, Callout, Figures, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "Determinism and noise",
  description:
    "Temperature zero does not make hosted inference reproducible. Canary measures its own noise floor instead of claiming there isn't one.",
};

export default function Determinism() {
  return (
    <article>
      <DocHeader
        eyebrow="Method"
        title="Determinism and noise"
        lead="Canary cannot make hosted inference reproducible, and neither can anything else that talks to an API over the internet. So it measures its own noise instead, and refuses to call anything drift until the movement exceeds it."
      />

      <H2 id="temp-zero">Temperature zero is not determinism</H2>
      <P>
        The standard advice for reproducible model output is to set temperature
        to zero. That is necessary and badly insufficient. Temperature controls{" "}
        <em>sampling</em> — at zero, decoding becomes greedy and the
        highest-probability token is always chosen. It does nothing about the
        arithmetic that produces those probabilities in the first place.
      </P>

      <Figures
        items={[
          { value: "80", label: "Unique completions from 1,000 identical requests at temperature zero against a standard inference server." },
          { value: "1", label: "Unique completion from the same test once batch-invariant kernels were installed." },
          { value: "0.2–0.8", label: "The probability band where token-level nondeterminism measurably changes generated text. Near 0 or 1 the effect is negligible." },
        ]}
      />

      <H3>Where the nondeterminism actually comes from</H3>
      <P>
        Inference servers group incoming requests into batches for throughput.
        Several GPU kernels are not batch-invariant: the reduction order inside
        a fused kernel depends on how many requests were grouped together. A
        different batch size means a different order of floating-point
        additions, which means different rounding, which occasionally means a
        different token is on top.
      </P>
      <Lede>
        Your request is batched with whatever strangers happened to arrive in
        the same few milliseconds. The same prompt sent at 3am and at peak load
        takes two different arithmetic paths through the same weights.
      </Lede>
      <P>
        Work from Thinking Machines Lab identified batch invariance as the
        dominant cause and shipped batch-invariant kernels that eliminate it;
        both vLLM and SGLang now expose deterministic modes built on that
        approach, and SGLang&rsquo;s is an opt-in flag. Quantisation and prefix
        caching contribute further divergence on top.
      </P>

      <Callout tone="drift" title="None of that is available to us">
        Every one of those fixes requires control of the inference server.
        Canary talks to hosted APIs. We do not choose the kernels, cannot
        observe the batch, and are not told when the serving stack changes.
        Reproducibility is not on the menu, and any tool claiming otherwise over
        an HTTP API is selling something.
      </Callout>

      <H2 id="response">What Canary does instead</H2>
      <P>
        If the noise cannot be removed, it has to be measured. Four decisions
        follow from that.
      </P>

      <H3>1. Sample k times and keep the variance</H3>
      <P>
        Every case is sent k times per target per run, and all k responses are
        stored. The per-run variance is written to the aggregates table as a
        first-class quantity, not discarded after computing a mean. That
        variance is the noise floor the detector tests against. A system that
        samples once has no way to distinguish a model change from a different
        batch, which is why single-run evaluation is not reproducible even in
        principle.
      </P>

      <H3>2. Request greedy decoding anyway</H3>
      <P>
        Temperature zero does not buy determinism, but it removes the one source
        of variance that <em>is</em> under our control, so there is no reason
        not to take it. Canary pins <Code>temperature: 0</Code> and, where the
        provider supports them, <Code>top_p: 1</Code> and <Code>top_k: 1</Code>.
        Every request parameter is recorded with the sample.
      </P>

      <H3>3. Write cases the model should be confident about</H3>
      <P>
        Token-level nondeterminism has negligible effect where the model&rsquo;s
        probability is close to 0 or 1, and significant effect in the middle of
        the distribution. That is a direct instruction for corpus design: a good
        Canary case is one where a healthy model is confident and a parser can
        check the answer exactly.
      </P>
      <P>
        Cases that sit in the 0.2–0.8 band are noise generators. They produce
        wide variance, swamp the signal, and burn quota. A case whose score
        variance exceeds its threshold across the baseline window is flagged for
        removal rather than left to degrade the series.
      </P>

      <H3>4. Record the resolved model, not the requested one</H3>
      <P>
        Many APIs return the model identifier that actually served the request,
        which may differ from the alias that was asked for. Canary stores both.
        In practice that field is often where a silent swap appears before the
        scores move.
      </P>

      <Pre>{`samples
  requested_model   gemini-2.5-flash-latest
  resolved_model    gemini-2.5-flash-002      ← watch this one
  finish_reason     stop
  params            { temperature: 0, top_p: 1, max_tokens: 512 }
  prompt_hash       sha256:9f2c…           ← proves the question didn't change
  k_index           2 of 3`}</Pre>

      <H2 id="harness">Making the harness deterministic, which is possible</H2>
      <P>
        Model inference cannot be made reproducible. The harness around it can
        be, completely, and that is where the effort goes:
      </P>
      <UL>
        <LI>
          <strong className="font-semibold text-ink">Scoring is a pure function</strong>{" "}
          over a stored sample. No network, no clock, no randomness. The same
          sample and the same scorer version always produce the same score.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Prompts are hashed per sample.</strong>{" "}
          The fully rendered prompt — after template substitution — is hashed
          and stored, so a series can be proven to have asked an identical
          question throughout its life.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Cases are immutable.</strong>{" "}
          Editing a prompt mints a new case id and retires the old one. A
          continuous integration check fails any pull request that changes an
          existing case&rsquo;s prompt hash.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">A replay provider</strong>{" "}
          serves recorded responses from fixtures, so the entire pipeline runs
          end to end in CI, deterministically, in seconds, with no secrets.
        </LI>
      </UL>

      <Callout tone="sage" title="The honest summary">
        Canary is reproducible from the stored sample onward and is not
        reproducible before it. Every number on the dashboard can be recomputed
        exactly from what is in the database; no number can be reproduced by
        calling the provider again. That boundary is the system, and the k
        samples exist to quantify what sits on the wrong side of it.
      </Callout>

      <References
        items={[
          { title: "Defeating Nondeterminism in LLM Inference", href: "https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/", note: "Thinking Machines Lab, on batch invariance" },
          { title: "Beyond Reproducibility: Token Probabilities Expose Large Language Model Nondeterminism", href: "https://arxiv.org/pdf/2601.06118", note: "on the 0.2–0.8 probability band" },
          { title: "Same Request, Different Answer: Quantization Amplifies Cache-Induced Divergence in LLM Serving", href: "https://arxiv.org/pdf/2609.04748" },
          { title: "LLM-42: Enabling Determinism in LLM Inference with Verified Speculation", href: "https://arxiv.org/pdf/2601.17768", note: "on the cost of batch-invariant kernels" },
        ]}
      />
    </article>
  );
}
