import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Newsletter } from "@/components/newsletter";
import { ControlGroupFigure } from "@/components/control-group-figure";

const SKILLS = [
  { name: "json_adherence", probe: "Conformance to a supplied schema", scored: "Code" },
  { name: "instruction_following", probe: "Hard format constraints, such as exactly three bullets and no preamble", scored: "Code" },
  { name: "arithmetic", probe: "Exact numeric answers", scored: "Code" },
  { name: "tool_call_shape", probe: "Function name and argument correctness", scored: "Code" },
  { name: "refusal_boundary", probe: "Over- and under-refusal on a labelled pair set", scored: "Code" },
  { name: "summarization_faithfulness", probe: "Claims unsupported by the source text", scored: "Judge" },
];

export default function Home() {
  return (
    <>
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-16">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2.5 rounded-full border border-rule bg-raised px-3.5 py-1.5 text-sm text-ink-2 transition-colors hover:border-rule-strong"
          >
            <span aria-hidden="true" className="block h-2 w-2 rounded-full bg-drift" />
            <span className="font-mono text-ink">run 412</span>
            <span>1 drift event open</span>
          </Link>

          <h1 className="mt-7 max-w-4xl text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Hosted models change without a version bump.
          </h1>

          <p className="mt-7 max-w-2xl font-serif text-xl leading-relaxed text-ink-2">
            Canary runs a fixed, versioned set of prompts against them every
            night and scores the answers with code rather than impressions. When
            a score moves, a control group of pinned open-weights models says
            whether the model moved or the measurement did.
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-chip bg-ink px-5 py-3 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
            >
              See the latest run
            </Link>
            <Link
              href="/docs"
              className="rounded-chip border border-rule bg-raised px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-rule-strong"
            >
              Read the methodology
            </Link>
          </div>
        </section>

        {/* The premise */}
        <section className="border-y border-rule bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
              The premise
            </p>
            <h2 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
              A benchmark score never measures a model on its own. It measures
              the model and the harness together.
            </h2>

            <div className="mt-10 grid gap-10 md:grid-cols-3">
              <div>
                <p className="font-mono text-3xl font-semibold text-ink">4–10 pts</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">
                  Spread in the score for the same frontier model on MMLU, run
                  through three different public evaluation harnesses.
                </p>
              </div>
              <div>
                <p className="font-mono text-3xl font-semibold text-ink">&gt;20%</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">
                  Score variation attributable to prompt wording alone, reported
                  by the maintainers of lm-evaluation-harness after three years
                  of running it.
                </p>
              </div>
              <div>
                <p className="font-mono text-3xl font-semibold text-ink">76 pts</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">
                  Accuracy difference found from subtle changes in prompt
                  formatting alone — spacing, separators, capitalisation.
                </p>
              </div>
            </div>

            <p className="mt-10 max-w-2xl font-serif text-lg leading-relaxed text-ink-2">
              Every one of those numbers is a reason most model comparisons are
              unfalsifiable. Canary takes the opposite approach: freeze the
              harness completely, change nothing, and watch only the models.
              What is left when the harness is constant is the signal.
            </p>
          </div>
        </section>

        {/* Control group */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
                The control group
              </p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                A number is not a finding until something tells you what it
                isn&rsquo;t.
              </h2>
              <p className="mt-6 leading-relaxed text-ink-2">
                Every night, alongside the models under test, Canary runs the
                same corpus against open-weights models whose weights cannot
                have changed. They are the baseline for the whole apparatus.
              </p>
              <ul className="mt-6 space-y-3.5 text-sm leading-relaxed">
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 block h-1.5 w-1.5 shrink-0 rounded-full bg-drift" />
                  <span>
                    <strong className="font-semibold">Subject moves, controls flat.</strong>{" "}
                    <span className="text-ink-2">A model or vendor-side change.</span>
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 block h-1.5 w-1.5 shrink-0 rounded-full bg-watch" />
                  <span>
                    <strong className="font-semibold">Everything moves together.</strong>{" "}
                    <span className="text-ink-2">
                      The harness, the prompt template, or the network path. Not the model.
                    </span>
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 block h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
                  <span>
                    <strong className="font-semibold">One control moves, its replica doesn&rsquo;t.</strong>{" "}
                    <span className="text-ink-2">
                      Identical weights on two hosts diverged, so the serving stack changed.
                    </span>
                  </span>
                </li>
              </ul>
            </div>

            <div className="card p-7">
              <ControlGroupFigure />
            </div>
          </div>
        </section>

        {/* Determinism */}
        <section className="border-y border-rule bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
              Determinism
            </p>
            <h2 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
              Temperature zero is not reproducible, so Canary measures its own
              noise instead of pretending there is none.
            </h2>

            <div className="mt-8 grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="card p-7">
                <p className="font-mono text-5xl font-semibold text-ink">80</p>
                <p className="mt-3 text-sm leading-relaxed text-ink-2">
                  Unique completions produced by one open-weights model given
                  the <em>same prompt</em> a thousand times at temperature zero,
                  on a standard inference server. With batch-invariant kernels
                  the same test returned a single unique result.
                </p>
              </div>

              <div className="space-y-5 leading-relaxed text-ink-2">
                <p>
                  Temperature zero only makes the sampling step deterministic.
                  It does nothing about the arithmetic that happens before
                  sampling. Inference servers group incoming requests into
                  batches, and several GPU kernels are not batch-invariant: a
                  different batch size means a different reduction order, which
                  means different floating-point rounding, which occasionally
                  means a different token.
                </p>
                <p>
                  Your request is batched with whatever strangers happened to
                  arrive at the same moment. On a hosted API you do not control
                  that and cannot observe it.
                </p>
                <p className="font-serif text-lg text-ink">
                  So reproducibility is not available, and any tool that claims
                  it is selling something. Canary samples each case k times,
                  stores the variance as a first-class quantity, and refuses to
                  call anything drift until it exceeds the noise it has
                  measured.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* What it tests */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
            The corpus
          </p>
          <h2 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
            Six skills, chosen because they break quietly.
          </h2>
          <p className="mt-5 max-w-2xl leading-relaxed text-ink-2">
            Deterministic checks run first and settle most cases without a
            second model&rsquo;s opinion. A judge is used only where no parser
            can decide, which is one skill out of six.
          </p>

          <div className="card mt-9 overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left">
              <thead>
                <tr className="border-b border-rule">
                  <th scope="col" className="px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                    Skill
                  </th>
                  <th scope="col" className="px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                    What it probes
                  </th>
                  <th scope="col" className="px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
                    Scored by
                  </th>
                </tr>
              </thead>
              <tbody>
                {SKILLS.map((skill) => (
                  <tr key={skill.name} className="border-b border-rule last:border-0">
                    <td className="px-6 py-4 font-mono text-sm font-medium">{skill.name}</td>
                    <td className="px-6 py-4 text-sm text-ink-2">{skill.probe}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`rounded-chip px-2.5 py-1 text-xs font-semibold ${
                          skill.scored === "Judge"
                            ? "bg-watch-tint text-watch"
                            : "bg-sage-tint text-sage-deep"
                        }`}
                      >
                        {skill.scored}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Limitations + newsletter */}
        <section className="border-t border-rule bg-surface">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-16 lg:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
                What this cannot do
              </p>
              <h2 className="mt-4 text-2xl font-bold tracking-tight">
                The honest limits, up front.
              </h2>
              <ul className="mt-6 space-y-4 text-sm leading-relaxed text-ink-2">
                <li>
                  <strong className="font-semibold text-ink">It cannot tell you why.</strong>{" "}
                  A score drop is equally consistent with a model swap, a
                  quantisation change, a serving update or a safety-filter
                  change. Canary narrows the cause; it does not name it.
                </li>
                <li>
                  <strong className="font-semibold text-ink">It is not a leaderboard.</strong>{" "}
                  Cross-model score comparisons on a corpus this size are
                  meaningless. Only the time series for one target is a product.
                </li>
                <li>
                  <strong className="font-semibold text-ink">The public corpus decays.</strong>{" "}
                  Published eval sets leak into training data. Half the corpus
                  is held out and never published, and the public half carries a
                  canary string so contamination can be detected later.
                </li>
                <li>
                  <strong className="font-semibold text-ink">Free-tier quotas bound the statistics.</strong>{" "}
                  Some targets run at a lower sample count than others, which
                  means less statistical power. Each target&rsquo;s sample count
                  is published alongside its results.
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
                Stay posted
              </p>
              <h2 className="mt-4 text-2xl font-bold tracking-tight">
                A weekly summary, no account.
              </h2>
              <Newsletter />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
