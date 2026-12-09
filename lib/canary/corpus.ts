import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import type { Assertion, EvalCase, TargetConfig } from "./types";

/**
 * Every corpus file, in one place.
 *
 * Previously hardcoded separately in the runner, the scorer and the lint,
 * which meant adding a file to one and forgetting the others silently scored
 * nothing. A list that must agree in three places eventually will not.
 */
export const CORPUS_FILES = [
  "corpus/cases/json-adherence.yaml",
  "corpus/cases/instruction-following.yaml",
  "corpus/cases/arithmetic.yaml",
];

/** sha256 of the fully rendered prompt. The series' proof of identity. */
export function hashPrompt(prompt: string): string {
  return `sha256:${createHash("sha256").update(prompt).digest("hex")}`;
}

interface RawCase {
  id: string;
  skill: string;
  description?: string;
  k?: number;
  prompt: string;
  params?: Record<string, unknown>;
  assertions: Assertion[];
  retired?: boolean;
}

export async function loadCorpus(paths: string[]): Promise<EvalCase[]> {
  const cases: EvalCase[] = [];
  const seen = new Set<string>();

  for (const path of paths) {
    const parsed = parse(await readFile(path, "utf8")) as { cases?: RawCase[] };
    for (const raw of parsed.cases ?? []) {
      if (seen.has(raw.id)) {
        throw new Error(`Duplicate case id "${raw.id}" in ${path}`);
      }
      seen.add(raw.id);

      cases.push({
        id: raw.id,
        skill: raw.skill,
        description: raw.description ?? "",
        k: raw.k ?? 3,
        prompt: raw.prompt,
        params: raw.params ?? {},
        assertions: raw.assertions,
        retired: raw.retired ?? false,
        promptHash: hashPrompt(raw.prompt),
      });
    }
  }

  return cases.filter((c) => !c.retired);
}

interface RawTarget {
  key: string;
  provider: string;
  modelId: string;
  role: TargetConfig["role"];
  pinned?: boolean;
  label: string;
  params?: Record<string, unknown>;
}

export async function loadTargets(path: string): Promise<TargetConfig[]> {
  const parsed = parse(await readFile(path, "utf8")) as { targets?: RawTarget[] };
  return (parsed.targets ?? []).map((t) => ({
    key: t.key,
    provider: t.provider,
    modelId: t.modelId,
    role: t.role,
    pinned: t.pinned ?? false,
    label: t.label,
    params: t.params ?? {},
  }));
}
