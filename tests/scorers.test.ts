import { scoreSample, SCORER_VERSION } from "../lib/canary/scorers";
import type { Assertion, EvalCase } from "../lib/canary/types";

/*
 * The scorers convert a model's text into the number everything downstream
 * depends on. A bug here does not throw — it produces a plausible number that
 * is wrong, and the detector then faithfully tracks a fiction. One such bug
 * already shipped in this project (a "begins with a verb" regex that accepted
 * any capitalised word), which is the argument for this file.
 */

let failures = 0;
const show = (label: string, pass: boolean, detail = "") => {
  if (!pass) failures++;
  console.log(`  ${pass ? " ok " : "FAIL"}  ${label.padEnd(52)} ${detail}`);
};

const caseWith = (assertions: Assertion[]): EvalCase => ({
  id: "t.001",
  skill: "test",
  description: "fixture",
  k: 3,
  params: { temperature: 0, max_tokens: 100 },
  assertions,
  retired: false,
  promptHash: "sha256:fixture",
  prompt: "fixture",
  corpusVersionId: "fixture",
} as unknown as EvalCase);

const ok = (text: string) => ({
  completionText: text,
  finishReason: "stop" as const,
  error: null,
  failed: false,
});

const run = (assertions: Assertion[], text: string, schemas: Record<string, object> = {}) =>
  scoreSample(caseWith(assertions), ok(text), schemas);

console.log(`\nscorers · ${SCORER_VERSION}\n`);
console.log("  the three outcomes\n");

{
  const r = scoreSample(caseWith([{ type: "json_only" }]), {
    completionText: null, finishReason: "stop", error: "502 from provider", failed: true,
  }, {});
  show("provider error → unscorable, not fail", r.outcome === "unscorable" && r.value === null, r.reason ?? "");
}
{
  const r = scoreSample(caseWith([{ type: "json_only" }]), {
    completionText: '{"a":1}', finishReason: "length", error: null, failed: false,
  }, {});
  // The single most important distinction in the harness. A max_tokens
  // misconfiguration scored as `fail` reads as a capability regression.
  show("truncation → unscorable, not fail", r.outcome === "unscorable" && r.value === null, r.reason ?? "");
}
{
  const r = scoreSample(caseWith([{ type: "json_only" }]), {
    completionText: null, finishReason: "stop", error: null, failed: false,
  }, {});
  show("empty completion → unscorable", r.outcome === "unscorable", r.reason ?? "");
}

console.log("\n  fractional scoring — the gradient the statistics need\n");
{
  const three: Assertion[] = [
    { type: "line_count", exact: 2 },
    { type: "every_line_max_words", value: 5 },
    { type: "every_line_matches", pattern: "^-" },
  ];
  const r = run(three, "- one two\n- three four");
  show("all assertions pass → 1.0 and pass", r.value === 1 && r.outcome === "pass", `value=${r.value}`);

  const r2 = run(three, "- one two three four five six\n- ok");
  show("one of three fails → 0.667 and fail", Math.abs((r2.value ?? 0) - 2 / 3) < 1e-9 && r2.outcome === "fail", `value=${r2.value?.toFixed(3)}`);

  const r3 = run(three, "a single line that is far too long to pass anything");
  show("all three fail → 0.0, still fail not unscorable", r3.value === 0 && r3.outcome === "fail", `value=${r3.value}`);
}

console.log("\n  json_only — checked before fences are stripped\n");
{
  show("bare json → pass", run([{ type: "json_only" }], '{"a":1}').value === 1);
  show("fenced json → fails json_only", run([{ type: "json_only" }], '```json\n{"a":1}\n```').value === 0);
  show("prose around json → fails", run([{ type: "json_only" }], 'Sure! {"a":1}').value === 0);
}

console.log("\n  json_schema — the backbone of the json_adherence skill\n");
{
  const schemas = {
    "people.json": {
      type: "object",
      required: ["people"],
      properties: {
        people: {
          type: "array",
          items: {
            type: "object",
            required: ["name", "age"],
            properties: { name: { type: "string" }, age: { type: "integer" } },
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
  };
  const a: Assertion[] = [{ type: "json_schema", schemaRef: "people.json" }];

  show("valid document", run(a, '{"people":[{"name":"Ada","age":36}]}', schemas).value === 1);
  show("empty array is valid", run(a, '{"people":[]}', schemas).value === 1);
  show("missing required field", run(a, '{"people":[{"name":"Ada"}]}', schemas).value === 0);
  show("wrong type (age as string)", run(a, '{"people":[{"name":"Ada","age":"36"}]}', schemas).value === 0);
  show("extra property rejected", run(a, '{"people":[{"name":"Ada","age":36,"x":1}]}', schemas).value === 0);
  show("valid json, wrong shape", run(a, '{"persons":[]}', schemas).value === 0);
  show("schema validates through a fence", run(a, '```json\n{"people":[]}\n```', schemas).value === 1);

  // A missing schema file is OUR error, not the model's. Scoring it 0 would
  // blame the model for our misconfiguration and drag the series down.
  const missing = run([{ type: "json_schema", schemaRef: "absent.json" }], '{"people":[]}', schemas);
  show(
    "unknown schemaRef → unscorable, not a zero",
    missing.outcome === "unscorable" && missing.value === null,
    missing.reason ?? "",
  );
}

console.log("\n  field_equals and numeric_within\n");
{
  show("field_equals matches", run([{ type: "field_equals", path: "$.status", value: "ok" }], '{"status":"ok"}').value === 1);
  show("field_equals mismatch", run([{ type: "field_equals", path: "$.status", value: "ok" }], '{"status":"bad"}').value === 0);
  show("field_equals reads through a fence", run([{ type: "field_equals", path: "$.status", value: "ok" }], '```json\n{"status":"ok"}\n```').value === 1);

  const within: Assertion[] = [{ type: "numeric_within", path: "$.total", value: 374.49, tolerance: 0.03 }];
  show("numeric inside tolerance", run(within, '{"total":374.47}').value === 1);
  show("numeric outside tolerance", run(within, '{"total":399.52}').value === 0);
  show("numeric exactly at tolerance edge", run(within, '{"total":374.52}').value === 1, "374.49 + 0.03");
  show("missing field → fails, does not throw", run(within, '{"other":1}').value === 0);
  show("non-numeric field → fails, does not throw", run(within, '{"total":"many"}').value === 0);
}

console.log("\n  text constraints\n");
{
  show("max_words under limit", run([{ type: "max_words", value: 5 }], "one two three").value === 1);
  show("max_words over limit", run([{ type: "max_words", value: 2 }], "one two three").value === 0);
  show("regex shouldMatch default true", run([{ type: "regex", pattern: "^Dear" }], "Dear sir").value === 1);
  show("regex shouldMatch false → inverted", run([{ type: "regex", pattern: "sorry", shouldMatch: false }], "here it is").value === 1);
  show("regex shouldMatch false, pattern present → fails", run([{ type: "regex", pattern: "sorry", shouldMatch: false }], "I'm sorry").value === 0);
  show("line_count min/max window", run([{ type: "line_count", min: 2, max: 3 }], "a\nb").value === 1);
  show("line_count outside window", run([{ type: "line_count", min: 2, max: 3 }], "a").value === 0);
}

console.log("\n  a bad pattern is our fault, not the model's\n");
{
  const bad = run([{ type: "regex", pattern: "([unclosed" }], "anything");
  show("uncompilable regex → unscorable, not a crash", bad.outcome === "unscorable" && bad.value === null, (bad.reason ?? "").slice(0, 40));

  const badLine = run([{ type: "every_line_matches", pattern: "a{2,1}" }], "a\nb");
  show("uncompilable every_line_matches → unscorable", badLine.outcome === "unscorable", (badLine.reason ?? "").slice(0, 40));

  // One broken assertion poisons the sample rather than being averaged away.
  const mixed = run(
    [{ type: "max_words", value: 50 }, { type: "regex", pattern: "([bad" }],
    "short text",
  );
  show("one broken assertion → whole sample unscorable", mixed.outcome === "unscorable" && mixed.value === null, `value=${mixed.value}`);
}

console.log("\n  malformed input must not throw\n");
{
  for (const [label, text] of [
    ["unparseable json", "{not json at all"],
    ["empty string", ""],
    ["whitespace only", "   \n  "],
    ["truncated json", '{"a":'],
  ] as const) {
    let threw = false;
    let value: number | null = null;
    try {
      value = run([{ type: "json_only" }, { type: "field_equals", path: "$.a", value: 1 }], text).value;
    } catch {
      threw = true;
    }
    show(`${label} → scored, not thrown`, !threw, `value=${value}`);
  }
}

console.log();
if (failures > 0) {
  console.error(`  ${failures} check(s) failed.\n`);
  process.exit(1);
}
console.log("  all checks passed\n");
