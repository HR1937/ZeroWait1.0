import { randomUUID } from "crypto";
import {
  AIErrorCode,
  AIGenerateTextRequest,
  AIGenerateTextResponse,
  AIProviderError,
  AIProviderName,
  AIServiceLogEntry,
  IAIProvider,
} from "./ai.types";
import { GeminiProvider } from "./providers/gemini.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { env } from "../../config/env";

// ─────────────────────────────────────────────────────────────────────────────
//  AIService — centralized AI service with primary/fallback routing
//
//  All business logic (ai-summary, clinical notes, etc.) calls ONLY this class.
//  Never import a provider directly in business code.
// ─────────────────────────────────────────────────────────────────────────────

interface AIServiceConfig {
  primaryProvider: AIProviderName;
  fallbackProvider: AIProviderName;
  /** Per-attempt timeout in ms */
  timeoutMs: number;
  /** Max retries on a single provider before switching to fallback */
  maxRetriesPerProvider: number;
  /** Initial delay for exponential backoff (ms) */
  initialBackoffMs: number;
  /** Max backoff delay (ms) */
  maxBackoffMs: number;
  /** Health check period (ms) — 0 to disable */
  healthCheckIntervalMs: number;
}

const DEFAULT_CONFIG: AIServiceConfig = {
  primaryProvider: (env.PRIMARY_LLM_PROVIDER as AIProviderName) ?? "gemini",
  fallbackProvider: (env.FALLBACK_LLM_PROVIDER as AIProviderName) ?? "openai",
  timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  maxRetriesPerProvider: env.AI_MAX_RETRIES_PER_PROVIDER,
  initialBackoffMs: 500,
  maxBackoffMs: 8000,
  healthCheckIntervalMs: 5 * 60 * 1000, // 5 min
};

// Errors that should trigger fallback immediately (no point retrying)
const NON_RETRYABLE_CODES: Set<AIErrorCode> = new Set([
  "QUOTA_EXCEEDED",
  "INVALID_RESPONSE",
]);

// Errors that are retryable on the same provider before fallback
const RETRYABLE_CODES: Set<AIErrorCode> = new Set([
  "TIMEOUT",
  "RATE_LIMITED",
  "SERVER_ERROR",
  "PROVIDER_UNAVAILABLE",
  "UNKNOWN",
]);

export class AIService {
  private readonly providers: Map<AIProviderName, IAIProvider>;
  private readonly config: AIServiceConfig;
  private readonly providerHealth: Map<AIProviderName, boolean> = new Map();
  private healthCheckTimer?: ReturnType<typeof setInterval>;

  constructor(config: Partial<AIServiceConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    this.providers = new Map<AIProviderName, IAIProvider>([
      ["gemini", new GeminiProvider()],
      ["openai", new OpenAIProvider()],
    ]);

    // Assume healthy until proven otherwise
    this.providerHealth.set("gemini", true);
    this.providerHealth.set("openai", true);

    if (this.config.healthCheckIntervalMs > 0) {
      this.startHealthChecks();
    }
  }

  // ── PUBLIC API ─────────────────────────────────────────────────────────────

  /**
   * Main entry point for all AI text generation.
   * Returns a result or throws if both providers fail.
   */
  async generateText(req: AIGenerateTextRequest): Promise<AIGenerateTextResponse> {
    const requestId = randomUUID();
    const primary = this.config.primaryProvider;
    const fallback = this.config.fallbackProvider;

    // Try primary with retries
    try {
      const result = await this.tryWithRetries(primary, req, requestId);
      return result;
    } catch (primaryErr) {
      const fallbackReason = this.describeFallbackReason(primaryErr);

      this.log({
        timestamp: new Date().toISOString(),
        requestId,
        provider: primary,
        model: this.providers.get(primary)!.model,
        action: "fallback",
        errorCode: primaryErr instanceof AIProviderError ? primaryErr.code : "UNKNOWN",
        errorMessage: (primaryErr as Error).message,
        fallbackReason,
      });

      // Try fallback
      try {
        const fallbackResult = await this.tryWithRetries(fallback, req, requestId);
        return { ...fallbackResult, isFallback: true };
      } catch (fallbackErr) {
        // Both providers exhausted
        this.log({
          timestamp: new Date().toISOString(),
          requestId,
          provider: fallback,
          model: this.providers.get(fallback)!.model,
          action: "failure",
          errorCode: fallbackErr instanceof AIProviderError ? (fallbackErr as AIProviderError).code : "UNKNOWN",
          errorMessage: (fallbackErr as Error).message,
        });

        throw new AIProviderError(
          `Both AI providers failed. Primary (${primary}): ${(primaryErr as Error).message}. Fallback (${fallback}): ${(fallbackErr as Error).message}`,
          fallback,
          "PROVIDER_UNAVAILABLE",
          false,
          { primaryErr, fallbackErr },
        );
      }
    }
  }

  /**
   * Generate JSON — convenience wrapper.
   * Returns the parsed object or throws.
   */
  async generateJSON<T = unknown>(
    req: Omit<AIGenerateTextRequest, "expectJson">,
  ): Promise<T> {
    const result = await this.generateText({ ...req, expectJson: true });
    return result.parsed as T;
  }

  /** Run health checks on all providers immediately */
  async checkAllProviders(): Promise<Record<AIProviderName, boolean>> {
    const results = await Promise.all(
      Array.from(this.providers.entries()).map(async ([name, p]) => {
        const t0 = Date.now();
        const healthy = await p.checkHealth(5000);
        const latencyMs = Date.now() - t0;
        this.providerHealth.set(name, healthy);
        this.log({
          timestamp: new Date().toISOString(),
          requestId: "health-check",
          provider: name,
          model: p.model,
          action: "health_check",
          latencyMs,
        });
        return [name, healthy] as [AIProviderName, boolean];
      }),
    );
    return Object.fromEntries(results) as Record<AIProviderName, boolean>;
  }

  /** Current health status without running checks */
  getHealthStatus(): Record<AIProviderName, boolean> {
    return Object.fromEntries(this.providerHealth) as Record<AIProviderName, boolean>;
  }

  /** Return metadata useful for debug endpoints */
  getConfig() {
    return {
      primaryProvider: this.config.primaryProvider,
      fallbackProvider: this.config.fallbackProvider,
      timeoutMs: this.config.timeoutMs,
      maxRetriesPerProvider: this.config.maxRetriesPerProvider,
      providers: Array.from(this.providers.entries()).map(([name, p]) => ({
        name,
        model: p.model,
        healthy: this.providerHealth.get(name),
      })),
    };
  }

  stop() {
    if (this.healthCheckTimer) clearInterval(this.healthCheckTimer);
  }

  // ── PRIVATE ────────────────────────────────────────────────────────────────

  private async tryWithRetries(
    providerName: AIProviderName,
    req: AIGenerateTextRequest,
    requestId: string,
  ): Promise<AIGenerateTextResponse> {
    const provider = this.providers.get(providerName);
    if (!provider) throw new AIProviderError(`Unknown provider: ${providerName}`, providerName, "UNKNOWN", false);

    let lastErr: AIProviderError | undefined;

    for (let attempt = 0; attempt <= this.config.maxRetriesPerProvider; attempt++) {
      if (attempt > 0) {
        const delay = this.backoffMs(attempt);
        this.log({
          timestamp: new Date().toISOString(),
          requestId,
          provider: providerName,
          model: provider.model,
          action: "attempt",
          errorMessage: `Retry ${attempt}/${this.config.maxRetriesPerProvider} after ${delay}ms. Last error: ${lastErr?.message}`,
        });
        await sleep(delay);
      }

      const t0 = Date.now();

      this.log({
        timestamp: new Date().toISOString(),
        requestId,
        provider: providerName,
        model: provider.model,
        action: "attempt",
      });

      try {
        const result = await provider.generateText(req, this.config.timeoutMs);
        const latencyMs = Date.now() - t0;

        this.log({
          timestamp: new Date().toISOString(),
          requestId,
          provider: providerName,
          model: provider.model,
          action: "success",
          latencyMs,
          isFallback: result.isFallback,
        });

        return result;
      } catch (err) {
        const latencyMs = Date.now() - t0;
        const aiErr = err instanceof AIProviderError
          ? err
          : new AIProviderError((err as Error).message, providerName, "UNKNOWN", true, err);

        this.log({
          timestamp: new Date().toISOString(),
          requestId,
          provider: providerName,
          model: provider.model,
          action: "failure",
          latencyMs,
          errorCode: aiErr.code,
          errorMessage: aiErr.message,
        });

        lastErr = aiErr;

        // Non-retryable errors — bail out immediately
        if (!aiErr.retryable || NON_RETRYABLE_CODES.has(aiErr.code)) break;
      }
    }

    throw lastErr!;
  }

  private backoffMs(attempt: number): number {
    const jitter = Math.random() * 200;
    return Math.min(
      this.config.initialBackoffMs * 2 ** (attempt - 1) + jitter,
      this.config.maxBackoffMs,
    );
  }

  private describeFallbackReason(err: unknown): string {
    if (!(err instanceof AIProviderError)) return "Unknown primary provider error";
    const reasons: Record<AIErrorCode, string> = {
      TIMEOUT:              "Primary provider timed out",
      RATE_LIMITED:         "Primary provider is rate-limited",
      QUOTA_EXCEEDED:       "Primary provider quota exhausted",
      SERVER_ERROR:         "Primary provider returned a 5xx error",
      INVALID_RESPONSE:     "Primary provider returned invalid/empty response",
      PROVIDER_UNAVAILABLE: "Primary provider is unavailable",
      UNKNOWN:              "Primary provider failed with an unknown error",
    };
    return reasons[err.code] ?? "Primary provider failed";
  }

  private startHealthChecks() {
    this.healthCheckTimer = setInterval(async () => {
      try {
        await this.checkAllProviders();
      } catch {
        // Health checks must never crash the process
      }
    }, this.config.healthCheckIntervalMs);

    // Don't block process exit on this timer
    if (this.healthCheckTimer.unref) this.healthCheckTimer.unref();
  }

  // ── Structured logger ──────────────────────────────────────────────────────
  private log(entry: AIServiceLogEntry) {
    const level = entry.action === "failure" ? "error" : entry.action === "fallback" ? "warn" : "info";
    const parts: string[] = [
      `[AI][${entry.action.toUpperCase()}]`,
      `provider=${entry.provider}`,
      `model=${entry.model}`,
      `reqId=${entry.requestId.slice(0, 8)}`,
    ];
    if (entry.latencyMs !== undefined) parts.push(`latency=${entry.latencyMs}ms`);
    if (entry.errorCode) parts.push(`code=${entry.errorCode}`);
    if (entry.errorMessage) parts.push(`err="${entry.errorMessage}"`);
    if (entry.fallbackReason) parts.push(`fallbackReason="${entry.fallbackReason}"`);
    if (entry.isFallback) parts.push("IS_FALLBACK=true");

    const msg = parts.join(" ");
    if (level === "error") console.error(msg);
    else if (level === "warn") console.warn(msg);
    else console.log(msg);
  }
}

// ── Singleton export ───────────────────────────────────────────────────────────
// Use this singleton throughout the application.
export const aiService = new AIService();

// ── Utility ───────────────────────────────────────────────────────────────────
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
