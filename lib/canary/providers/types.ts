import type { CompletionResult, ProviderLimits } from "../types";

export interface CompletionRequest {
  modelId: string;
  prompt: string;
  params: Record<string, unknown>;
}

export interface Provider {
  readonly name: string;
  readonly limits: ProviderLimits;
  complete(request: CompletionRequest): Promise<CompletionResult>;
}
