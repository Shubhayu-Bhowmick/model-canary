import { detect, type SeriesInput } from "../lib/canary/detect";
import { permutationTest } from "../lib/canary/stats";

const P = { effectFloor: 0.05, fdrQ: 0.1, cusumK: 0.5, cusumH: 5, minStdDev: 0.01, permutations: 4000 };

const TARGETS = [
  { label: "gpt-oss-120b", role: "control" },
  { label: "gpt-oss-20b", role: "control" },
  { label: "qwen3.8-27b", role: "control" },
];
const SKILLS = ["json_adherence", "instruction_following", "arithmetic", "tool_call_shape", "refusal_boundary", "summ_faithfulness", "long_context"];

/** 14 baseline runs x 3 samples, flat at `level`, plus optional jitter. */
function build(level: number, jitter = 0) {
  const baseline: number[] = [];
  const trailingMeans: number[] = [];
  for (let r = 0; r < 14; r++) {
    const run = [0, 1, 2].map((i) => level - ((r + i) % 3 === 0 ? jitter : 0));
    baseline.push(...run);
    trailingMeans.push(run.reduce((a, b) => a + b, 0) / 3);
  }
  return { baseline, trailingMeans };
}

function scenario(
  name: string,
  mutate: (key: string, role: string) => { current: number[]; jitter?: number } | null,
) {
  const inputs: SeriesInput[] = [];
  for (const t of TARGETS) for (const sk of SKILLS) {
    const key = `${t.label}·${sk}`;
    const m = mutate(key, t.role);
    const { baseline, trailingMeans } = build(1.0, m?.jitter ?? 0);
    inputs.push({ key, role: t.role, modelId: t.label, skill: sk, current: m?.current ?? [1, 1, 1], baseline, trailingMeans });
  }
  const { flagged, controlMoved } = detect(inputs, P);
  return { flagged, controlMoved, n: inputs.length };
}

let failures = 0;
const show = (label: string, pass: boolean, detail: string) => {
  if (!pass) failures++;
  console.log(`  ${pass ? " ok " : "FAIL"}  ${label.padEnd(50)} ${detail}`);
};

console.log("\ndetector — injected drift\n");

// 1. nothing happened
let r = scenario("quiet", () => null);
show("21 flat series → no alarms", r.flagged.length === 0, `${r.flagged.length} flagged of ${r.n}`);

// 2. one series drops hard, everything else flat
r = scenario("one drop", (key) =>
  key === "qwen3.8-27b·arithmetic" ? { current: [0.833, 0.833, 0.833] } : null);
show("one 0.167 drop → exactly 1 flagged",
  r.flagged.length === 1 && r.flagged[0].key === "qwen3.8-27b·arithmetic",
  r.flagged.map((f) => `${f.key} Δ${f.delta.toFixed(3)} q=${f.q.toFixed(4)}`).join(", "));

// 3. a change too small to act on
r = scenario("below floor", (key) =>
  key === "qwen3.8-27b·arithmetic" ? { current: [0.98, 0.98, 0.98] } : null);
show("0.02 drop → below the effect floor, not reported",
  r.flagged.length === 0, `${r.flagged.length} flagged (Δ0.02 < floor 0.05)`);

// 4. everything moves together — the harness, not the models
r = scenario("harness", () => ({ current: [0.9, 0.9, 0.9] }));
show("all 21 move together → control gate trips",
  r.controlMoved && r.flagged.length === 21, `controlMoved=${r.controlMoved}, ${r.flagged.length} flagged`);

// 5. the slope a pairwise test is blind to
const slopeInputs: SeriesInput[] = [];
for (const t of TARGETS) for (const sk of SKILLS) {
  const key = `${t.label}·${sk}`;
  const slipping = key === "gpt-oss-20b·instruction_following";
  const baseline: number[] = []; const trailingMeans: number[] = [];
  for (let run = 0; run < 14; run++) {
    const lvl = slipping ? 1.0 - run * 0.006 : 1.0;
    baseline.push(lvl, lvl, lvl); trailingMeans.push(lvl);
  }
  slopeInputs.push({
    key, role: t.role, modelId: t.label, skill: sk,
    current: slipping ? [0.92, 0.92, 0.92] : [1, 1, 1],
    baseline, trailingMeans,
  });
}
const slope = detect(slopeInputs, P);
show("slow decline → caught by cusum",
  slope.flagged.some((f) => f.key === "gpt-oss-20b·instruction_following" && f.cusumAlarm === "down"),
  slope.flagged.map((f) => `${f.key} cusum=${f.cusumAlarm}`).join(", ") || "none");

// 6. the guard
r = scenario("degenerate", (key) =>
  key === "qwen3.8-27b·arithmetic" ? { current: [0.833, 0.833, 0.833] } : null);
const g = r.flagged[0];
show("zero-variance baseline → finite effect size",
  g !== undefined && Number.isFinite(g.d) && g.degenerate,
  g ? `d=${g.d.toFixed(1)} degenerate=${g.degenerate}` : "no verdict");

// 7. noisy but unchanged
r = scenario("noisy", () => ({ current: [1, 0.667, 1], jitter: 0.333 }));
show("noisy series, same distribution → no alarm",
  r.flagged.length === 0, `${r.flagged.length} flagged of ${r.n}`);
console.log();

// The reason the minimum is three RUNS and not three samples: below that the
// permutation test cannot produce a p-value small enough to survive the
// multiple-comparison correction, so it would report "no drift" with
// certainty whatever the models did.
console.log("\n  attribution — what turns a number into a finding\n");
{
  const mk = (key: string, role: string, modelId: string, dropped: boolean): SeriesInput => ({
    key, role, modelId, skill: "arithmetic",
    current: dropped ? [0.8, 0.8, 0.8] : [1, 1, 1],
    baseline: Array(42).fill(1),
    trailingMeans: Array(14).fill(1),
  });

  // Subject moves, controls flat -> the model or its vendor.
  let r = detect([
    mk("subj", "subject", "gemini-flash", true),
    mk("ctl1", "control", "gpt-oss-120b", false),
    mk("ctl2", "control", "gpt-oss-20b", false),
  ], P);
  show("subject moves, controls flat → model",
    r.flagged.length === 1 && r.flagged[0].cause === "model",
    r.flagged.map((f) => `${f.key}=${f.cause}`).join(" "));

  // Everything moves together -> us, not them.
  r = detect([
    mk("subj", "subject", "gemini-flash", true),
    mk("ctl1", "control", "gpt-oss-120b", true),
  ], P);
  show("subject and control move together → harness_suspect",
    r.flagged.every((f) => f.cause === "harness_suspect"),
    r.flagged.map((f) => `${f.key}=${f.cause}`).join(" "));

  // Same weights, two providers, only one moved -> that host.
  r = detect([
    mk("groq-oss", "control", "gpt-oss-120b", true),
    mk("cerebras-oss", "replica", "gpt-oss-120b", false),
    mk("subj", "subject", "gemini-flash", false),
  ], P);
  show("replica pair disagrees → host_suspect",
    r.flagged.length === 1 && r.flagged[0].cause === "host_suspect",
    r.flagged.map((f) => `${f.key}=${f.cause}`).join(" "));

  // The roster Canary actually runs today.
  r = detect([
    mk("ctl1", "control", "gpt-oss-120b", true),
    mk("ctl2", "control", "gpt-oss-20b", false),
  ], P);
  show("control-only roster → flagged as harness, and disclosed",
    r.rosterHasSubject === false && r.flagged.every((f) => f.cause === "harness_suspect"),
    `rosterHasSubject=${r.rosterHasSubject}`);
}

console.log("\n  minimum baseline — can the test even reject?\n");
{
  const rank1 = (1 / 9) * 0.1; // BH threshold at rank one over 9 series
  for (const runs of [1, 2, 3]) {
    const baseline = Array(runs * 3).fill(1.0);
    // As stark a drop as the scale allows. If this cannot reject, nothing can.
    const p = permutationTest([0, 0, 0], baseline, 4000);
    const canReject = p <= rank1;
    show(
      `${runs} baseline run(s) → ${canReject ? "can" : "cannot"} reject at BH rank 1`,
      canReject === runs >= 3,
      `min p=${p.toFixed(4)} vs ${rank1.toFixed(4)}`,
    );
  }
}

if (failures > 0) {
  console.error(`\n  ${failures} check(s) failed.\n`);
  process.exit(1);
}
console.log("  all checks passed\n");
