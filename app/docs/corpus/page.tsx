import type { Metadata } from "next";
import {
  DocHeader, H2, H3, P, Lede, UL, LI, Code, Pre, Callout, References,
} from "@/components/docs/prose";

export const metadata: Metadata = {
  title: "The corpus",
  description:
    "Case format, immutability, the skill taxonomy, and how Canary handles the fact that any published eval set eventually leaks into training data.",
};

export default function Corpus() {
  return (
    <article>
      <DocHeader
        eyebrow="Method"
        title="The corpus"
        lead="The corpus is YAML in git, and it is append-only. A case is never edited in place, because editing a prompt silently changes what the time series has been measuring."
      />

      <H2 id="immutability">Immutability</H2>
      <P>
        Editing a case&rsquo;s prompt would mean the series before the edit and
        the series after it are answers to different questions, plotted on the
        same line. So a change mints a new case id and sets{" "}
        <Code>retired: true</Code> on the old one, which keeps its history and
        draws a visible series break on the chart.
      </P>
      <P>
        This is enforced in continuous integration, not by discipline. A corpus
        lint step diffs the corpus against the base branch and fails the pull
        request if any existing case id&rsquo;s prompt hash changed.
      </P>

      <H2 id="format">Case format</H2>
      <Pre>{`id: json.nested_schema.001      # immutable
skill: json_adherence
k: 3                            # samples per target per run
params:
  temperature: 0
  max_tokens: 512
prompt: |
  Extract every person named below and return only JSON
  matching the schema. No prose, no code fences.
  ...
assertions:
  - type: json_schema
    schema_ref: ./schemas/people.json
  - type: json_only
  - type: field_equals
    path: $.people[0].name
    value: Ada Lovelace`}</Pre>

      <P>
        A judged case would carry a rubric and a verdict schema instead, and its
        deterministic assertions still run first:
      </P>

      <Pre>{`id: summ.faithful.004
skill: summarization_faithfulness
k: 3
prompt_file: ./fixtures/article_004.md
assertions:
  - type: max_words
    value: 60
judge:
  rubric_ref: ./rubrics/faithfulness.md
  verdict_schema: ./schemas/verdict.json
  gold: supported               # calibration cases only`}</Pre>

      <H2 id="skills">The skill taxonomy</H2>
      <P>
        Skills are chosen on one criterion: they break quietly. A model that
        stops answering entirely needs no monitoring tool to detect. A model
        that starts wrapping its JSON in code fences, or adding a sentence of
        preamble before a response that is parsed by position, breaks
        production silently and shows up as a support ticket three weeks later.
      </P>

      <div className="card mt-7 overflow-x-auto">
        <table className="w-full min-w-[38rem] text-left text-sm">
          <thead>
            <tr className="border-b border-rule">
              <th scope="col" className="px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">Skill</th>
              <th scope="col" className="px-5 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">Why it drifts</th>
            </tr>
          </thead>
          <tbody className="text-ink-2">
            {[
              ["json_adherence", "Output post-processing changes on the provider side"],
              ["instruction_following", "Preference tuning changes verbosity and formatting habits"],
              ["arithmetic", "Routing and quantisation changes"],
              ["tool_call_shape", "Tool-calling stack updates"],
              ["refusal_boundary", "Safety tuning updates, in both directions"],
              ["summarization_faithfulness", "No parser can decide it; needs a rubric and a judge, so it is not in the corpus yet"],
            ].map(([skill, why]) => (
              <tr key={skill} className="border-b border-rule last:border-0">
                <td className="px-5 py-3 font-mono text-ink">{skill}</td>
                <td className="px-5 py-3">{why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <H3>Case design follows from the noise model</H3>
      <P>
        Token-level nondeterminism has negligible effect where the model is
        confident and significant effect where its probability sits in the
        middle of the range. A good case is therefore one a healthy model
        answers confidently and a parser can check exactly. Ambiguous cases are
        noise generators that burn quota and widen every confidence interval
        around them.
      </P>

      <H2 id="contamination">Contamination</H2>
      <Lede>
        Any published evaluation set eventually ends up in training data. This
        is not a risk to be managed indefinitely; it is a certainty to be
        planned around.
      </Lede>
      <P>
        The evidence is unambiguous. Frontier models have been shown to
        reproduce the BIG-Bench canary string — a GUID planted specifically so
        that curators could exclude the dataset — which means the benchmark it
        was protecting was in their training data. GSM1k was built as a clean
        retest of GSM8K precisely because the original had leaked, and withheld
        its full question set to stay clean.
      </P>

      <H3>What Canary does about it</H3>
      <UL>
        <LI>
          <strong className="font-semibold text-ink">A held-out half.</strong>{" "}
          Half the corpus is never published, in any form. The public half
          exists so the methodology can be inspected; the private half is what
          the headline numbers are computed from.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">A canary string in the public half.</strong>{" "}
          Every public case file carries the standard marker so that curators
          can exclude it and so that leakage can be probed for later. Its two
          known weaknesses are documented rather than glossed over: a marker can
          simply be stripped before training, and probing for it properly needs
          log-probability access that hosted APIs often do not give.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Rotation.</strong> Public
          cases are retired on a schedule and replaced, so the public half
          stays a methodology demonstration rather than becoming a stale
          benchmark.
        </LI>
        <LI>
          <strong className="font-semibold text-ink">Contamination is mostly orthogonal here.</strong>{" "}
          This matters less for Canary than for a leaderboard: Canary measures{" "}
          <em>change over time in one model</em>, and a case that leaked into
          training data still reveals drift as long as it leaked before the
          baseline window began. Absolute scores are contaminated; deltas
          largely are not. This is the one place where not being a leaderboard
          is an advantage.
        </LI>
      </UL>

      <Callout tone="kraft" title="Reading the numbers correctly">
        Because of all of the above, a Canary score should never be compared
        against a published benchmark number or against another model&rsquo;s
        Canary score. The only valid comparison is a target against its own
        past.
      </Callout>

      <References
        items={[
          { title: "Recent Advances in LLM Benchmarks against Data Contamination", href: "https://arxiv.org/pdf/2502.17521", note: "on canary strings and their limits" },
          { title: "BIG-Bench Canary Contamination in GPT-4", href: "https://www.lesswrong.com/posts/kSmHMoaLKGcGgyWzs/big-bench-canary-contamination-in-gpt-4" },
          { title: "A Careful Examination of Large Language Model Performance on Grade School Arithmetic", href: "https://arxiv.org/abs/2405.00332", note: "GSM1k, the clean retest of GSM8K" },
          { title: "Beyond Reproducibility: Token Probabilities Expose Large Language Model Nondeterminism", href: "https://arxiv.org/pdf/2601.06118", note: "on confident cases being quieter" },
        ]}
      />
    </article>
  );
}
