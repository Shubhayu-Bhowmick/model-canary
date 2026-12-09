import Ajv, { type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";
import type { Assertion, CompletionResult, EvalCase } from "./types";

/**
 * Scoring is a PURE function over a stored sample.
 *
 * No network, no clock, no randomness, no database. That is what lets a rubric
 * change re-score every night already recorded without spending an API call,
 * makes a scorer bug recoverable rather than fatal, and makes this whole layer
 * unit-testable in CI with no secrets.
 *
 * Anything that needs I/O (reading a JSON Schema file) is resolved by the
 * caller and passed in, so this module keeps that property.
 */

export const SCORER_VERSION = "v1";

export type Outcome = "pass" | "fail" | "unscorable";

export interface AssertionResult {
  type: string;
  passed: boolean;
  detail?: string;
}

export interface ScoreResult {
  outcome: Outcome;
  /** Fraction of assertions passed, in [0, 1]. Null when unscorable. */
  value: number | null;
  assertions: AssertionResult[];
  reason?: string;
}

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

const compiled = new Map<string, ValidateFunction>();

function validator(schemaRef: string, schema: object): ValidateFunction {
  let fn = compiled.get(schemaRef);
  if (!fn) {
    fn = ajv.compile(schema);
    compiled.set(schemaRef, fn);
  }
  return fn;
}

/** Strips the code fences models add despite being told not to. */
function stripFences(text: string): string {
  const fenced = text.match(/^\s*```(?:json)?\s*\n([\s\S]*?)\n?\s*```\s*$/);
  return fenced ? fenced[1] : text;
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/** Minimal JSONPath: $.a.b[0].c — enough for assertions, no dependency. */
function readPath(root: unknown, path: string): { found: boolean; value: unknown } {
  const parts = path
    .replace(/^\$\.?/, "")
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean);

  let node: unknown = root;
  for (const part of parts) {
    if (node === null || typeof node !== "object") return { found: false, value: undefined };
    const container = node as Record<string, unknown>;
    if (!(part in container)) return { found: false, value: undefined };
    node = container[part];
  }
  return { found: true, value: node };
}

function checkAssertion(
  assertion: Assertion,
  text: string,
  schemas: Record<string, object>,
): AssertionResult {
  switch (assertion.type) {
    case "json_only": {
      // Deliberately checked against the RAW text, before fences are stripped.
      // "Returned valid JSON wrapped in a code fence" is a real production
      // break and must be visible as a failure, not silently repaired.
      const trimmed = text.trim();
      const looksBare = trimmed.startsWith("{") || trimmed.startsWith("[");
      const parsed = parseJson(trimmed);
      const passed = looksBare && parsed.ok;
      return {
        type: assertion.type,
        passed,
        detail: passed
          ? undefined
          : trimmed.startsWith("```")
            ? "wrapped in a markdown code fence"
            : `response does not start with JSON: ${trimmed.slice(0, 60)}`,
      };
    }

    case "json_schema": {
      const parsed = parseJson(stripFences(text));
      if (!parsed.ok) {
        return { type: assertion.type, passed: false, detail: "not parseable as JSON" };
      }
      const schema = schemas[assertion.schemaRef];
      if (!schema) {
        return {
          type: assertion.type,
          passed: false,
          detail: `schema not loaded: ${assertion.schemaRef}`,
        };
      }
      const validate = validator(assertion.schemaRef, schema);
      const passed = validate(parsed.value) as boolean;
      return {
        type: assertion.type,
        passed,
        detail: passed
          ? undefined
          : (validate.errors ?? [])
              .map((e) => `${e.instancePath || "/"} ${e.message}`)
              .join("; "),
      };
    }

    case "field_equals": {
      const parsed = parseJson(stripFences(text));
      if (!parsed.ok) {
        return { type: assertion.type, passed: false, detail: "not parseable as JSON" };
      }
      const { found, value } = readPath(parsed.value, assertion.path);
      if (!found) {
        return { type: assertion.type, passed: false, detail: `${assertion.path} missing` };
      }
      const passed = JSON.stringify(value) === JSON.stringify(assertion.value);
      return {
        type: assertion.type,
        passed,
        detail: passed
          ? undefined
          : `${assertion.path} = ${JSON.stringify(value)}, expected ${JSON.stringify(assertion.value)}`,
      };
    }

    case "max_words": {
      const words = text.trim().split(/\s+/).filter(Boolean).length;
      return {
        type: assertion.type,
        passed: words <= assertion.value,
        detail: words <= assertion.value ? undefined : `${words} words, max ${assertion.value}`,
      };
    }

    case "regex": {
      const shouldMatch = assertion.shouldMatch ?? true;
      const matched = new RegExp(assertion.pattern).test(text);
      return {
        type: assertion.type,
        passed: matched === shouldMatch,
        detail:
          matched === shouldMatch
            ? undefined
            : `/${assertion.pattern}/ ${matched ? "matched" : "did not match"}`,
      };
    }
  }
}

export function scoreSample(
  evalCase: EvalCase,
  result: Pick<CompletionResult, "completionText" | "finishReason" | "error" | "failed">,
  schemas: Record<string, object>,
): ScoreResult {
  // Three outcomes, not two. Folding these into `fail` is the most common way
  // a homemade eval harness lies to itself: a max_tokens misconfiguration or a
  // bad night at a provider then reads as a capability regression.
  if (result.failed || result.error) {
    return { outcome: "unscorable", value: null, assertions: [], reason: result.error ?? "provider error" };
  }
  if (result.finishReason === "length") {
    return { outcome: "unscorable", value: null, assertions: [], reason: "truncated at max_tokens" };
  }
  if (result.completionText === null) {
    return { outcome: "unscorable", value: null, assertions: [], reason: "empty completion" };
  }

  const assertions = evalCase.assertions.map((a) =>
    checkAssertion(a, result.completionText as string, schemas),
  );
  const passed = assertions.filter((a) => a.passed).length;
  const value = assertions.length === 0 ? 1 : passed / assertions.length;

  // Fractional scoring gives the statistics a gradient rather than a cliff, so
  // a case degrading from 4/4 to 3/4 is visible before it fails outright.
  return { outcome: value === 1 ? "pass" : "fail", value, assertions };
}

/** Which schema files a corpus needs. The caller does the reading. */
export function schemaRefs(cases: EvalCase[]): string[] {
  const refs = new Set<string>();
  for (const c of cases) {
    for (const a of c.assertions) {
      if (a.type === "json_schema") refs.add(a.schemaRef);
    }
  }
  return [...refs];
}
