import {
  benjaminiHochberg, cusum, effectSize, permutationTest, stdDev,
} from "../lib/canary/stats";

let failures = 0;
const ok = (label: string, pass: boolean, detail = "") => {
  if (!pass) failures++;
  console.log(`  ${pass ? " ok " : "FAIL"}  ${label.padEnd(46)} ${detail}`);
};

console.log("\npermutation test\n");
const flat = Array(21).fill(1);
const p1 = permutationTest(flat, flat);
ok("identical flat series → p = 1", p1 === 1, `p=${p1}`);

const dropped = [0.83, 0.83, 0.83];
const p2 = permutationTest(dropped, flat);
ok("clean separation → p is minimal", p2 < 0.01, `p=${p2.toFixed(5)}`);

const noisy = [0.97, 1, 0.98, 1, 0.99];
const noisyBase = [1, 0.98, 1, 0.99, 1, 0.97, 1, 0.99];
const p3 = permutationTest(noisy, noisyBase);
ok("overlapping noise → not significant", p3 > 0.05, `p=${p3.toFixed(3)}`);

const a = permutationTest(dropped, flat);
const b = permutationTest(dropped, flat);
ok("deterministic across calls", a === b, `${a.toFixed(5)} == ${b.toFixed(5)}`);

console.log("\nbenjamini-hochberg (q = 0.10)\n");
// 30 tests: one genuinely tiny, the rest uniform-ish noise
const ps = [0.0004, ...Array.from({ length: 29 }, (_, i) => 0.1 + i * 0.03)];
const bh = benjaminiHochberg(ps, 0.1);
ok("1 true signal among 30 → exactly 1 rejected",
   bh.rejected.filter(Boolean).length === 1 && bh.rejected[0],
   `rejected=${bh.rejected.filter(Boolean).length}`);

const allNoise = Array.from({ length: 30 }, (_, i) => 0.04 + i * 0.032);
const bh2 = benjaminiHochberg(allNoise, 0.1);
ok("30 noise p-values incl. 2 under 0.05 → none rejected",
   bh2.rejected.filter(Boolean).length === 0,
   `${allNoise.filter((p) => p < 0.05).length} were under naive 0.05`);

console.log("\neffect size — the zero-variance guard\n");
const e1 = effectSize(dropped, flat);
ok("zero-variance baseline does not return Infinity",
   Number.isFinite(e1.d), `d=${e1.d.toFixed(2)} delta=${e1.delta.toFixed(3)} degenerate=${e1.degenerate}`);
const e2 = effectSize(flat, flat);
ok("no movement on zero variance → d = 0", e2.d === 0, `d=${e2.d}`);
const e3 = effectSize([0.8, 0.82, 0.78], [0.9, 0.92, 0.88]);
ok("ordinary case → sensible d", Number.isFinite(e3.d) && !e3.degenerate, `d=${e3.d.toFixed(2)}`);

console.log("\ncusum — the slope a pairwise test misses\n");
const base = Array(14).fill(0.95);
const refSd = Math.max(stdDev(base), 0.01);
const slope = Array.from({ length: 10 }, (_, i) => 0.95 - i * 0.004);
const cSlope = cusum(slope, 0.95, refSd, 0.5, 5);
ok("gradual decline is caught", cSlope.alarm === "down", `low=${cSlope.low.toFixed(1)}`);
const cFlat = cusum(Array(10).fill(0.95), 0.95, refSd, 0.5, 5);
ok("flat series stays quiet", cFlat.alarm === null, `high=${cFlat.high} low=${cFlat.low}`);
console.log();

if (failures > 0) {
  console.error(`\n  ${failures} check(s) failed.\n`);
  process.exit(1);
}
console.log("  all checks passed\n");
