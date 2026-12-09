import type { ProviderLimits } from "../types";
import { OpenAICompatibleProvider } from "./openai-compatible";
import { ReplayProvider } from "./replay";
import type { Provider } from "./types";

export type { Provider, CompletionRequest } from "./types";
export { ReplayProvider } from "./replay";
export { OpenAICompatibleProvider } from "./openai-compatible";

/**
 * Published free-tier limits, as of the last check. These move without notice,
 * so they live here to be corrected rather than being discovered through 429s.
 * The runner budgets to a fraction of them (CANARY_BUDGET_SCALE), leaving
 * headroom for retries.
 */
const REGISTRY: Record<
  string,
  { baseURL: string; envKey: string; limits: ProviderLimits }
> = {
  groq: {
    baseURL: "https://api.groq.com/openai/v1",
    envKey: "GROQ_API_KEY",
    limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200_000 },
  },
  cerebras: {
    baseURL: "https://api.cerebras.ai/v1",
    envKey: "CEREBRAS_API_KEY",
    // Cerebras bounds on monthly tokens rather than daily requests, so the
    // daily figure here is our own self-imposed ceiling.
    limits: { rpm: 30, rpd: 600, tpd: 33_000 },
  },
  gemini: {
    // Google exposes an OpenAI-compatible surface, so Gemini needs no
    // separate client — same request shape, same error handling, same
    // dead-target detection as every other target.
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    envKey: "GEMINI_API_KEY",
    // VERIFY THESE AGAINST YOUR OWN PROJECT before trusting the budget.
    // Google cut the free daily allowance for 2.5 Flash during 2025 and
    // reports of the new figure disagree — 250/day in the docs tables,
    // ~20/day for many accounts in practice. Limits are per PROJECT, not per
    // key, and reset at midnight Pacific rather than UTC, so they do not line
    // up with the run schedule. aistudio.google.com/rate-limit shows yours.
    //
    // At 21 calls per run and four runs a day, 250/day is comfortable and
    // 20/day does not permit even one run. If yours is the low figure, give
    // this target a corpus subset in config/targets.yaml rather than
    // dropping the cadence for every other target.
    // MEASURED, not published. A 429 on 2026-12-10 named the real figure for
    // this project: limit 20 requests/day, quota
    // GenerateRequestsPerDayPerProjectPerModel-FreeTier, for
    // gemini-3.8-flash — which is what gemini-flash-latest currently
    // resolves to. The docs tables still say 250. Per MODEL and per PROJECT,
    // so switching the alias to a different tier gets a different budget.
    //
    // A full run is 21 calls, so one run cannot complete inside this quota.
    // Anything pointing at this alias needs a reduced corpus, a slower
    // cadence, or a cheaper model.
    limits: { rpm: 10, rpd: 20, tpm: 250_000 },
  },
  mistral: {
    baseURL: "https://api.mistral.ai/v1",
    envKey: "MISTRAL_API_KEY",
    // Mistral's free limits are account-specific; confirm yours and correct.
    limits: { rpm: 30, rpd: 400 },
  },
};

export function createProvider(name: string): Provider {
  if (name === "replay") return new ReplayProvider();

  const entry = REGISTRY[name];
  if (!entry) {
    throw new Error(
      `Unknown provider "${name}". Known: ${Object.keys(REGISTRY).join(", ")}, replay`,
    );
  }

  const apiKey = process.env[entry.envKey];
  if (!apiKey) {
    throw new Error(`${entry.envKey} is not set — needed for provider "${name}"`);
  }

  return new OpenAICompatibleProvider({
    name,
    baseURL: entry.baseURL,
    apiKey,
    limits: entry.limits,
  });
}

export function providerLimits(name: string): ProviderLimits {
  return REGISTRY[name]?.limits ?? { rpm: 60, rpd: 10_000 };
}
