# Model Canary

**A regression test suite for hosted language models.**

Hosted models change without a version bump. Your prompts stop working and
nobody sends a changelog. Canary runs a fixed, versioned set of prompts against
several models every six hours, scores the answers with code rather than
impressions, and watches for the moment behaviour moves.

[Live dashboard](https://model-canary.vercel.app) · [Methodology](https://model-canary.vercel.app/docs)

---

## The premise

A benchmark score is not a property of a model. It is a property of a model
**and the apparatus that measured it**.

| Finding | Source |
| --- | --- |
| 4–10 point spread for the same model on MMLU across three public harnesses | reproducibility study, 2024 |
| >20% score variation from prompt wording alone | EleutherAI, *Lessons from the Trenches* |
| Up to 76 points from prompt *formatting* — spacing, separators, capitalisation | Sclar et al. |

Every one of those is a reason most model comparisons are unfalsifiable.
Canary takes the opposite approach: **freeze the harness completely, change
nothing, and watch only the models.** What moves when the apparatus is constant
is signal.

## The control group

A number is not a finding until something tells you what it *isn't*. Alongside
the models under test, Canary runs open-weights models whose weights cannot
have changed.

| Observation | What it means |
| --- | --- |
| Subject moves, controls flat | A model or vendor-side change |
| Everything moves together | The harness, the prompt template, or the network — **not** the model |
| One control moves, its replica doesn't | That host's serving stack changed *(needs a second provider; not yet configured)* |
| Judge agreement falls | The measuring instrument drifted; judged scores are suspect *(specified, not built)* |

## How a question is scored

No model grades anything here. Each case has a handful of boolean checks and
the score is the fraction that passed.

```
Prompt:  Extract every person below and return ONLY a JSON object.
         No prose, no markdown code fences.

Answer:  ```json
         {"people":[{"name":"Ada Lovelace","role":"mathematician"}, ...]}
         ```

  json_only      ✗  wrapped in a markdown code fence
  json_schema    ✓  structure is correct
  field_equals   ✓  first name is exactly "Ada Lovelace"

  score = 2/3 = 0.667
```

That 0.667 is the point. The model's *content* is perfect and your parser
would still crash on it. A human reading the answer would say it looks fine.

## Two corpus tiers

**Tripwires** sit at the ceiling — every healthy model scores 1.000. That is
correct for what they catch: format breakage is a step change caused by
tuning, and a zero-variance ceiling makes any movement unambiguous.

**Gradient cases** stack several independent constraints on one response. What
that buys is *resolution*: a binary case drops to 0.000 on any regression and
tells you something broke but not how much. With six checks, a partial
regression scores 0.833, 0.667, 0.167 — so the detector sees magnitude and
direction instead of a cliff.

It found something on its first run. `qwen3.8-27b` computed an invoice
subtotal of 434.20 against a true 407.00 — then carried that wrong figure
correctly through the discount, taxable amount, tax and total. One bad
multiplication, propagated perfectly through four dependent steps, scoring
0.167 with zero variance across every sample. A binary case would only have
said *failed*.

## Architecture

Four phases with durable storage between each. **Only the first spends
provider quota**, so the other three re-run over the full history for free.

```
canary run      calls each target k times per case, stores raw responses
canary score    pure function over stored samples — no network, no API key
canary analyze  baselines, significance, drift events          [not built yet]
canary report   opens GitHub issues, dedupes, resolves         [not built yet]
```

- **Raw responses are the source of truth.** Everything downstream is derived
  and rebuildable, which is what lets a rubric change re-score years of
  history without an API call.
- **Idempotency is enforced by the schema**, not the runner. Every write path
  has a natural key, so a retried job or a double-fired cron physically cannot
  duplicate a row.
- **Three outcomes, not two.** Truncation and provider errors are
  `unscorable`, never `fail`. Folding them together is how a bad night at a
  provider becomes a fake capability regression.
- **Cases are immutable.** Editing a prompt mints a new id; CI fails any PR
  that changes an existing case's prompt hash.
- **A replay provider** serves recorded fixtures, so the entire pipeline runs
  in CI deterministically with no keys and no network.

**Stack:** Next.js 16 · TypeScript · Drizzle · Neon Postgres · GitHub Actions ·
Vercel. Runs entirely on free tiers.

## Running it

```bash
npm install
cp .env.example .env.local        # fill in the values below
npm run db:migrate
npm run canary -- run             # calls the providers
npm run canary -- score           # scores what came back
npm run canary -- analyze         # tests each series, opens drift events
npm run dev
```

### Deploying a schema change

Migrations are run by hand, and the order matters:

```bash
npm run db:migrate   # FIRST, against the live database
git push             # only then
```

Vercel builds on push and will serve the new code within seconds. A commit
that adds a column and the query reading it will take the dashboard down for
the gap between deploy and migration — this has already happened once here.
Migrate first, every time.

This is deliberately not automated. A workflow holding write credentials that
applies schema changes to a live database on every push is a larger risk than
remembering two commands in the right order.

| Variable | Used by |
| --- | --- |
| `DATABASE_URL` | Dashboard — pooled Neon endpoint |
| `DATABASE_URL_UNPOOLED` | CLI and migrations — direct endpoint |
| `GROQ_API_KEY` | CLI only |
| `GEMINI_API_KEY` | CLI only — optional, needed to run the subject target |
| `CANARY_PROVIDER_MODE` | `live` or `replay` |

The dashboard holds exactly one secret: a pooled connection string. No
provider key ever reaches the web deployment, because the nightly CLI writes
to Postgres directly from GitHub Actions — the web app never calls a model.

Its only write path is the mailing-list signup, which touches one table. That
is why the dashboard needs no authentication: there is nothing to authorise.

## What this cannot do

- **It cannot tell you why.** A drop is equally consistent with a model swap,
  a quantisation change, a serving update or a safety-filter change. The
  control group narrows the cause to a category and stops there.
- **It cannot tell you whether a change is bad.** It measures movement against
  a baseline, not quality.
- **It is not a leaderboard.** The only valid comparison is a target against
  its own past. Cross-model comparison on a corpus this size is meaningless.
- **Results are not reproducible by re-running.** Hosted inference is not
  deterministic: at temperature zero, one open-weights model produced 80
  unique completions from 1,000 identical requests, because inference servers
  batch requests and several GPU kernels are not batch-invariant. Every number
  here is recomputable from stored samples; none is reproducible by calling
  the provider again.

## Status

Phase 0: collecting a baseline against a control-only roster.

- **Detection threshold.** A series becomes testable at **3 baseline runs** on
  the current corpus, not 14. Three is where the permutation test first
  becomes capable of rejecting at all: with 3 current and B baseline values
  there are C(3+B,3) arrangements, so the smallest reachable p-value is 1/C —
  0.050 at one baseline run, 0.012 at two, 0.0045 at three, against a
  correction threshold of 0.011. Below three runs the test would report "no
  drift" with certainty whatever the models did. The 14-run figure elsewhere
  is the full trailing window, not the point of activation.
- **Cadence.** The schedule is every six hours, but GitHub has not yet begun
  firing it; every run so far has been triggered manually.
- **Cause is pinned.** Every target is currently a `control`, so the control
  gate trips on any finding and no event can be attributed to model drift.
  That is deliberate for Phase 0 and changes when a subject is added.
- **No judge.** Every score is from a deterministic scorer. The judge is
  specified in the docs and not built.

## Licence

MIT — see [LICENSE](LICENSE).
