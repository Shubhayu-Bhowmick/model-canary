/**
 * Enforces case immutability in CI.
 *
 * Editing a case's prompt would mean the series before the edit and the series
 * after it are answers to different questions, plotted on the same line. The
 * rule is that a change mints a NEW case id and retires the old one — and this
 * makes that a rule the repository enforces rather than a convention someone
 * remembers.
 *
 * Fails the build if any existing case id's prompt hash changed against the
 * base ref.
 */
import { execSync } from "node:child_process";
import { parse } from "yaml";
import { hashPrompt } from "../lib/canary/corpus";

const CORPUS_FILES = ["corpus/cases/json-adherence.yaml"];
const BASE_REF = process.env.CANARY_BASE_REF ?? "origin/main";

interface RawCase {
  id: string;
  prompt: string;
}

function hashesAt(ref: string | null, file: string): Map<string, string> {
  const out = new Map<string, string>();
  let text: string;
  try {
    text =
      ref === null
        ? execSync(`cat ${file}`, { encoding: "utf8" })
        : execSync(`git show ${ref}:${file}`, { encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
  } catch {
    return out; // file is new at this ref
  }
  const parsed = parse(text) as { cases?: RawCase[] };
  for (const c of parsed.cases ?? []) out.set(c.id, hashPrompt(c.prompt));
  return out;
}

let violations = 0;

for (const file of CORPUS_FILES) {
  const before = hashesAt(BASE_REF, file);
  const after = hashesAt(null, file);

  for (const [id, hash] of after) {
    const previous = before.get(id);
    if (previous && previous !== hash) {
      console.error(
        `✗ ${file}: case "${id}" changed its prompt in place.\n` +
          `  Case ids are immutable. Mint a new id and set retired: true on the old one,\n` +
          `  or the time series silently compares answers to two different questions.`,
      );
      violations++;
    }
  }
}

if (violations === 0) {
  console.log("✓ corpus immutability: no case changed its prompt in place");
  process.exit(0);
}
process.exit(1);
