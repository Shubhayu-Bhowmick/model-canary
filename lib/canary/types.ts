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
  | { type: "regex"; pattern: string; shouldMatch?: boolean }
  /* Gradient-tier assertions. Several independent constraints on one response
   * give a case a fractional score, so gradual degradation is visible as a
   * score sliding rather than a case flipping. */
  | { type: "line_count"; exact?: number; min?: number; max?: number }
  | { type: "every_line_matches"; pattern: string }
  | { type: "every_line_max_words"; value: number }
  | { type: "numeric_within"; path: string; value: number; tolerance: number };

export interface EvalCase {
  /** Immutable. Editing a prompt mints a new id; it never changes in place. */
  id: string;
  skill: string;
  /** Plain language, for the dashboard. A case id explains nothing to a reader. */
  description: string;
  k: number;
  prompt: string;
  params: Record<string, unknown>;
  assertions: Assertion[];
  retired: boolean;
  /** sha256 of the fully rendered prompt. Proves the question never changed. */
  promptHash: string;
}

/**
 * Why a call failed, when it did.
 *
 * `not_found` is the one that matters. Hosted providers retire model ids
 * aggressively — Groq deprecated eight models from its free tier during 2026
 * alone — and a retired id returns 404 forever. Left as a generic failure it
 * would read as `unscorable` every run, so a dead target would look like a
 * sick one for weeks. It gets its own state and stops the run early.
 */
export type ErrorKind =
  | "not_found"
  | "auth"
  | "rate_limited"
  | "server"
  | "network";

/** Failures there is no point retrying within a run. */
export const FATAL_ERRORS: ReadonlySet<ErrorKind> = new Set<ErrorKind>([
  "not_found",
  "auth",
]);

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
  errorKind: ErrorKind | null;
  /** True for a transport or provider failure — scored unscorable, never fail. */
  failed: boolean;
}
