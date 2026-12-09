/** Shared types. Pure data — no I/O lives in this module or anything it imports. */

export type TargetRole = "subject" | "control" | "replica" | "judge";

export interface TargetConfig {
  key: string;
  provider: string;
  modelId: string;
  role: TargetRole;
  pinned: boolean;
  label: string;
  params?: Record<string, unknown>;
}

export interface ProviderLimits {
  /** Requests per minute, as published by the provider. */
  rpm: number;
  /** Requests per day. */
  rpd: number;
  /** Tokens per minute, where the provider caps it. */
  tpm?: number;
  /** Tokens per day. */
  tpd?: number;
}

export type Assertion =
  | { type: "json_schema"; schemaRef: string }
  | { type: "json_only" }
  | { type: "field_equals"; path: string; value: unknown }
  | { type: "max_words"; value: number }
  | { type: "regex"; pattern: string; shouldMatch?: boolean };

export interface EvalCase {
  /** Immutable. Editing a prompt mints a new id; it never changes in place. */
  id: string;
  skill: string;
  k: number;
  prompt: string;
  params: Record<string, unknown>;
  assertions: Assertion[];
  retired: boolean;
  /** sha256 of the fully rendered prompt. Proves the question never changed. */
  promptHash: string;
}

/** What a provider returns. The raw payload is kept verbatim alongside it. */
export interface CompletionResult {
  completionText: string | null;
  /** What the API said it served, which may differ from what we asked for. */
  resolvedModel: string | null;
  finishReason: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
  raw: unknown;
  error: string | null;
  /** True for a transport or provider failure — scored unscorable, never fail. */
  failed: boolean;
}
