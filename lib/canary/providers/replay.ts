import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CompletionResult, ProviderLimits } from "../types";
import type { CompletionRequest, Provider } from "./types";

/**
 * Serves recorded responses from disk instead of calling anything.
 *
 * This is the most useful adapter in the project. With it the whole pipeline
 * runs end to end in CI — deterministically, in seconds, with no API keys and
 * no network. It is also what makes the drift detector testable: take a
 * fixture set, inject a known regression into one skill, and assert that
 * exactly one event fires on the right series while the controls stay quiet.
 *
 * A drift detector that has never been shown to detect drift is a decorative
 * chart.
 */
export class ReplayProvider implements Provider {
  readonly name = "replay";
  readonly limits: ProviderLimits = {
    rpm: Number.MAX_SAFE_INTEGER,
    rpd: Number.MAX_SAFE_INTEGER,
  };

  constructor(private readonly fixtureDir = "fixtures/replay") {}

  /** Fixtures are keyed by model and prompt, so they survive case reordering. */
  static fixtureName(modelId: string, prompt: string): string {
    const hash = createHash("sha256").update(prompt).digest("hex").slice(0, 16);
    return `${modelId.replace(/[^a-zA-Z0-9._-]/g, "_")}.${hash}.json`;
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const name = ReplayProvider.fixtureName(request.modelId, request.prompt);
    const path = join(this.fixtureDir, name);

    try {
      const raw = JSON.parse(await readFile(path, "utf8"));
      const choice = raw.choices?.[0];
      return {
        completionText: choice?.message?.content ?? null,
        resolvedModel: raw.model ?? null,
        finishReason: choice?.finish_reason ?? null,
        promptTokens: raw.usage?.prompt_tokens ?? null,
        completionTokens: raw.usage?.completion_tokens ?? null,
        latencyMs: 0,
        raw,
        error: null,
        errorKind: null,
        failed: false,
      };
    } catch {
      return {
        completionText: null,
        resolvedModel: null,
        finishReason: null,
        promptTokens: null,
        completionTokens: null,
        latencyMs: 0,
        raw: null,
        error: `No replay fixture at ${path}. Record one with: canary run --record`,
        errorKind: "not_found",
        failed: true,
      };
    }
  }
}
