// ── AI ABSTRACTION LAYER — SHARED TYPES ────────────────────────────────────────
// All providers and the centralized AIService operate on these types.
// Business logic never imports provider-specific modules.

export type AIProviderName = "gemini" | "openai";

/** A single text generation request */
export interface AIGenerateTextRequest {
  prompt: string;
  /** System-level instruction (prepended as system role for OpenAI; part of prompt for Gemini) */
  systemPrompt?: string;
  /** Max tokens to generate */
  maxTokens?: number;
  /** Temperature 0–1 */
  temperature?: number;
  /** If set, expect the response to be valid JSON */
  expectJson?: boolean;
}

/** Structured result returned by any provider */
export interface AIGenerateTextResponse {
  text: string;
  /** JSON parsed from text if expectJson was true and parsing succeeded */
  parsed?: unknown;
  provider: AIProviderName;
  model: string;
  /** Wall-clock ms the provider call took */
  latencyMs: number;
  /** Whether this response came from a fallback provider */
  isFallback: boolean;
}

/** Errors the AI service can emit */
export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: AIProviderName,
    public readonly code: AIErrorCode,
    public readonly retryable: boolean,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}

export type AIErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "QUOTA_EXCEEDED"
  | "SERVER_ERROR"
  | "INVALID_RESPONSE"
  | "PROVIDER_UNAVAILABLE"
  | "UNKNOWN";

/** Interface every concrete provider adapter must implement */
export interface IAIProvider {
  readonly name: AIProviderName;
  readonly model: string;

  /**
   * Generate text. Throws AIProviderError on failure.
   * Implementations must NOT retry internally — retries are handled by AIService.
   */
  generateText(req: AIGenerateTextRequest, timeoutMs: number): Promise<AIGenerateTextResponse>;

  /**
   * Lightweight liveness check. Returns true if the provider is reachable.
   * Must resolve within healthCheckTimeoutMs.
   */
  checkHealth(timeoutMs?: number): Promise<boolean>;
}

/** Structured log entry emitted by AIService */
export interface AIServiceLogEntry {
  timestamp: string;
  requestId: string;
  provider: AIProviderName;
  model: string;
  action: "attempt" | "success" | "failure" | "fallback" | "health_check";
  latencyMs?: number;
  errorCode?: AIErrorCode;
  errorMessage?: string;
  isFallback?: boolean;
  fallbackReason?: string;
}
