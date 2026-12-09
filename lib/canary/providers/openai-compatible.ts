import OpenAI from "openai";
import type { CompletionResult, ErrorKind, ProviderLimits } from "../types";
import type { CompletionRequest, Provider } from "./types";

/**
 * One adapter for every provider that speaks the OpenAI Chat Completions
 * shape — Groq, Cerebras, Mistral, OpenRouter. Only the base URL, the key and
 * the published limits differ, so a new provider is a config entry rather than
 * a new file.
 *
 * Gemini deliberately does not go through here. Its OpenAI-compatibility shim
 * drops the model-version metadata in the native response, and that field is
 * the earliest signal of a silent alias swap — the exact thing this project
 * exists to catch.
 */
/**
 * Providers disagree on how they report an unknown model: some 404, some
 * return 400 with "model" in the message. Both mean the same thing — the id
 * is gone — and both should stop the run rather than burn the budget.
 */
function classify(err: unknown): ErrorKind {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status: unknown }).status)
      : NaN;
  const message = err instanceof Error ? err.message.toLowerCase() : "";

  if (status === 404) return "not_found";
  if (status === 400 && /model|not found|does not exist|decommission|deprecat/.test(message)) {
    return "not_found";
  }
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server";
  return "network";
}

export class OpenAICompatibleProvider implements Provider {
  readonly name: string;
  readonly limits: ProviderLimits;
  private readonly client: OpenAI;

  constructor(opts: {
    name: string;
    baseURL: string;
    apiKey: string;
    limits: ProviderLimits;
  }) {
    this.name = opts.name;
    this.limits = opts.limits;
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseURL,
      maxRetries: 0, // retries are the runner's job, so they stay budgeted
    });
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const startedAt = Date.now();
    try {
      const response = await this.client.chat.completions.create({
        model: request.modelId,
        messages: [{ role: "user", content: request.prompt }],
        ...request.params,
      });

      const choice = response.choices?.[0];
      return {
        completionText: choice?.message?.content ?? null,
        // Recorded rather than assumed: providers may serve something other
        // than the id that was requested.
        resolvedModel: response.model ?? null,
        finishReason: choice?.finish_reason ?? null,
        promptTokens: response.usage?.prompt_tokens ?? null,
        completionTokens: response.usage?.completion_tokens ?? null,
        latencyMs: Date.now() - startedAt,
        raw: response,
        error: null,
        errorKind: null,
        failed: false,
      };
    } catch (err) {
      // A failure here becomes `unscorable`, never `fail`. Counting a provider
      // outage as a wrong answer is how a bad night becomes a fake regression.
      return {
        completionText: null,
        resolvedModel: null,
        finishReason: null,
        promptTokens: null,
        completionTokens: null,
        latencyMs: Date.now() - startedAt,
        raw: null,
        error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        errorKind: classify(err),
        failed: true,
      };
    }
  }
}
