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
