import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Canvas, CornerAction } from "@/components/canvas";
import { Newsletter } from "@/components/newsletter";
import { ControlGroupFigure } from "@/components/control-group-figure";

const SKILLS = [
  { name: "json_adherence", probe: "Conformance to a supplied schema", tier: "Tripwire" },
  { name: "instruction_following", probe: "Hard format constraints, such as exactly three bullets", tier: "Gradient" },
  { name: "arithmetic", probe: "Multi-step figures that must all be right", tier: "Gradient" },
  { name: "tool_call_shape", probe: "Function name and argument correctness", tier: "Tripwire" },
  { name: "refusal_boundary", probe: "Over- and under-refusal on a labelled set", tier: "Tripwire" },
];

const PREMISE = [
  { figure: "4–10", unit: "points", note: "Spread for the same model on MMLU across three public evaluation harnesses." },
  { figure: ">20", unit: "percent", note: "Score variation from prompt wording alone, per the lm-evaluation-harness maintainers." },
  { figure: "76", unit: "points", note: "Difference from prompt formatting alone — spacing, separators, capitalisation." },
];

export default function Home() {
  return (
    <Canvas>
      <CornerAction href="https://github.com/Shubhayu-Bhowmick/model-canary">
        Star on GitHub
      </CornerAction>
      <SiteHeader />

      <main className="relative z-10">
        {/* ------------------------------------------------------- hero -- */}
        <section className="px-6 pb-16 pt-12 sm:px-10">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2.5 rounded-full border border-rule bg-raised px-4 py-2 text-sm text-ink-2 transition-colors hover:border-sage"
          >
            <span aria-hidden="true" className="block h-2 w-2 rounded-full bg-drift" />
            <span className="font-mono text-ink">live</span>
            <span>3 models · every 6 hours · collecting baseline</span>
          </Link>

          <h1 className="mt-8 max-w-[17ch] text-[clamp(2.5rem,5.6vw,4.75rem)] font-extrabold leading-[0.95] tracking-[-0.035em] text-sage-deep">
            Hosted models change without a version bump.
          </h1>

          <div className="mt-8 max-w-3xl">
            <p className="font-serif text-xl leading-relaxed text-ink-2">
              Canary runs a fixed set of prompts against them every six hours,
              scores the answers with code rather than impressions, and uses a
              pinned control group to tell a real change from a measurement
              artefact.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="rounded-full bg-sage-deep px-7 py-3.5 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
              >
                See the latest run
              </Link>
              <Link
                href="/docs"
                className="rounded-full border border-rule bg-raised px-7 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-sage"
              >
                Read the methodology
              </Link>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------- premise -- */}
        <section className="border-t border-rule/70 px-6 py-16 sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
            The premise
          </p>
          <h2 className="mt-5 max-w-[22ch] text-[clamp(1.75rem,3.2vw,2.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">
            A score is not a property of a model. It is a property of a model
            and the apparatus.
          </h2>

          <div className="mt-10 grid gap-px overflow-hidden rounded-[22px] border border-rule bg-rule sm:grid-cols-3">
            {PREMISE.map((p) => (
              <div key={p.note} className="bg-surface/80 p-8">
                <p className="flex items-baseline gap-2">
                  <span className="text-5xl font-extrabold tracking-[-0.04em] text-sage-deep">
                    {p.figure}
                  </span>
                  <span className="text-sm font-medium text-ink-2">{p.unit}</span>
                </p>
                <p className="mt-4 text-sm leading-relaxed text-ink-2">{p.note}</p>
              </div>
            ))}
          </div>

          <p className="mt-10 max-w-3xl font-serif text-xl leading-relaxed text-ink">
            Each of those is a reason most model comparisons are unfalsifiable.
            Canary takes the opposite approach: freeze the apparatus completely,
            change nothing, and watch only the models.
          </p>
        </section>

        {/* ---------------------------------------------- control group -- */}
        <section className="border-t border-rule/70 px-6 py-16 sm:px-10">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
                The control group
              </p>
              <h2 className="mt-5 text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em]">
                A number is not a finding until something tells you what it
                isn&rsquo;t.
              </h2>
              <p className="mt-6 max-w-xl leading-relaxed text-ink-2">
                Alongside the models under test, Canary runs open-weights models
                whose weights cannot have changed. They are the baseline for the
                whole apparatus.
              </p>
              <dl className="mt-8 divide-y divide-rule border-y border-rule">
                {[
                  ["Subject moves, controls flat", "A model or vendor-side change"],
                  ["Everything moves together", "The harness or the network — not the model"],
                  ["One control moves, its replica doesn't", "That host's serving stack changed"],
                ].map(([a, b]) => (
                  <div key={a} className="flex flex-wrap gap-x-6 gap-y-1 py-4">
                    <dt className="min-w-[17rem] flex-1 text-sm font-semibold">{a}</dt>
                    <dd className="flex-1 text-sm text-ink-2">{b}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-[22px] border border-rule bg-raised p-8">
              <ControlGroupFigure />
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------- corpus -- */}
        <section className="relative border-t border-rule/70 px-6 py-16 sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
            The corpus
          </p>
          <h2 className="mt-5 max-w-[20ch] text-[clamp(1.75rem,3.2vw,2.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">
            Six skills, chosen because they break quietly.
          </h2>
          <p className="mt-6 max-w-2xl leading-relaxed text-ink-2">
            Deterministic checks settle five of them without a second
            model&rsquo;s opinion. Tripwires sit at the ceiling and catch step
            changes; gradient cases stack several constraints so a partial
            regression has somewhere to land.
          </p>

          <div className="relative mt-14 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {SKILLS.map((s) => (
              <div key={s.name} className="card-flat flex flex-col p-6">
                <p className="font-mono text-[13px] font-semibold leading-snug text-ink">
                  {s.name}
                </p>
                <p className="mt-3 flex-1 text-[13px] leading-relaxed text-ink-2">
                  {s.probe}
                </p>
                <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.07em] text-ink-3">
                  {s.tier}
                </p>
              </div>
            ))}

            {/* The sixth breaks the row: the only skill no parser can settle. */}
            <div className="card-raised flex flex-col p-6 xl:-my-5">
              <p className="flex items-baseline gap-2">
                <span className="text-5xl font-extrabold leading-none tracking-[-0.04em] text-sage-deep">
                  1
                </span>
                <span className="text-xs font-medium text-ink-2">of six</span>
              </p>
              <p className="mt-4 font-mono text-[13px] font-semibold leading-snug">
                summarization_<wbr />faithfulness
              </p>
              <p className="mt-3 flex-1 text-[13px] leading-relaxed text-ink-2">
                Whether a claim is supported by its source. No parser decides
                this, so it is the one skill graded by a model.
              </p>
              <Link
                href="/docs/judge"
                className="mt-6 inline-flex w-fit rounded-full bg-sage-tint px-4 py-2 text-xs font-semibold text-sage-deep transition-colors hover:bg-sage hover:text-paper"
              >
                the judge →
              </Link>
            </div>

            <span className="float-badge -top-11 right-2 hidden xl:inline-flex">
              <span aria-hidden="true" className="block h-2 w-2 rounded-full bg-kraft" />
              Graded by a model, not a parser
            </span>
          </div>
        </section>

        {/* ----------------------------------------------- determinism -- */}
        <section className="border-t border-rule/70 px-6 py-16 sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
            Determinism
          </p>
          <div className="mt-5 grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:items-start">
            <div>
              <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em]">
                Temperature zero is not reproducible.
              </h2>
              <div className="mt-10 rounded-[22px] border border-sage-deep/30 bg-raised p-8">
                <p className="text-6xl font-extrabold tracking-[-0.04em] text-sage-deep">
                  80
                </p>
                <p className="mt-4 text-sm leading-relaxed text-ink-2">
                  Unique completions from <strong className="text-ink">1,000
                  identical requests</strong> at temperature zero, on a standard
                  inference server. With batch-invariant kernels the same test
                  returned one.
                </p>
              </div>
            </div>
            <div className="space-y-5 leading-relaxed text-ink-2">
              <p>
                Temperature zero only makes the sampling step deterministic. It
                does nothing about the arithmetic before it. Inference servers
                batch incoming requests, and several GPU kernels are not
                batch-invariant: a different batch size means a different
                reduction order, which means different rounding, which
                occasionally means a different token.
              </p>
              <p>
                Your request is batched with whatever strangers arrived in the
                same few milliseconds. On a hosted API you neither control that
                nor can observe it.
              </p>
              <p className="font-serif text-xl text-ink">
                So Canary samples each case k times, stores the variance as a
                first-class quantity, and refuses to call anything drift until
                it exceeds the noise it has measured.
              </p>
              <Link
                href="/docs/determinism"
                className="inline-flex rounded-full border border-rule bg-raised px-6 py-3 text-sm font-semibold text-ink transition-colors hover:border-sage"
              >
                How we handle it →
              </Link>
            </div>
          </div>
        </section>

        {/* ------------------------------------- limits + mailing list -- */}
        <section className="border-t border-rule/70 px-6 py-16 sm:px-10">
          <div className="grid gap-14 lg:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
                What this cannot do
              </p>
              <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.03em]">
                The honest limits, up front.
              </h2>
              <dl className="mt-8 divide-y divide-rule border-y border-rule">
                {[
                  ["It cannot tell you why", "A drop is equally consistent with a model swap, a quantisation change or a safety-filter update."],
                  ["It is not a leaderboard", "The only valid comparison is a target against its own past."],
                  ["The public corpus decays", "Published eval sets leak into training data. Half is held out and never published."],
                  ["Power varies by target", "Quota-constrained targets run fewer samples, so they detect only larger changes."],
                ].map(([a, b]) => (
                  <div key={a} className="py-4">
                    <dt className="text-sm font-semibold">{a}</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-ink-2">{b}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="rounded-[22px] border border-rule bg-raised p-8">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-ink-3">
                Stay posted
              </p>
              <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.03em]">
                A weekly summary, no account.
              </h2>
              <Newsletter />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </Canvas>
  );
}
