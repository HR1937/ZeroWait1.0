import OpenAI, { APIError } from "openai";
import {
  AIErrorCode,
  AIGenerateTextRequest,
  AIGenerateTextResponse,
  AIProviderError,
  IAIProvider,
} from "../ai.types";
import { env } from "../../../config/env";
import { withTimeout } from "./gemini.provider";

// ── OPENAI PROVIDER ADAPTER ───────────────────────────────────────────────────
// Wraps OpenAI Node SDK. Used as the fallback when Gemini fails.

export class OpenAIProvider implements IAIProvider {
  readonly name = "openai" as const;
  readonly model: string;

  private readonly client: OpenAI;

  constructor() {
    this.model = env.OPENAI_MODEL;
    this.client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      timeout: 60_000,        // sdk-level max; AIService enforces a tighter limit
      maxRetries: 0,           // AIService handles retries externally
    });
  }

  async generateText(
    req: AIGenerateTextRequest,
    timeoutMs: number,
  ): Promise<AIGenerateTextResponse> {
    const t0 = Date.now();

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
    if (req.systemPrompt) {
      messages.push({ role: "system", content: req.systemPrompt });
    }
    messages.push({ role: "user", content: req.prompt });

    const call = async () => {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages,
        max_tokens: req.maxTokens ?? 2048,
        temperature: req.temperature ?? 0.4,
        response_format: req.expectJson ? { type: "json_object" } : undefined,
      });
      return completion.choices[0]?.message?.content ?? "";
    };

    let text: string;
    try {
      text = await withTimeout(call(), timeoutMs, this.name);
    } catch (err) {
      throw this.normalizeError(err);
    }

    if (!text || text.trim().length === 0) {
      throw new AIProviderError(
        "OpenAI returned empty response",
        this.name,
        "INVALID_RESPONSE",
        true,
      );
    }

    const latencyMs = Date.now() - t0;
    let parsed: unknown;

    if (req.expectJson) {
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new AIProviderError(
          "OpenAI response_format=json_object returned non-JSON",
          this.name,
          "INVALID_RESPONSE",
          true,
        );
      }
    }

    return { text, parsed, provider: this.name, model: this.model, latencyMs, isFallback: false };
  }

  async checkHealth(timeoutMs = 5000): Promise<boolean> {
    try {
      await withTimeout(
        this.client.chat.completions.create({
          model: this.model,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 3,
        }),
        timeoutMs,
        this.name,
      );
      return true;
    } catch {
      return false;
    }
  }

  // ── Error normalizer ───────────────────────────────────────────────────────
  private normalizeError(err: unknown): AIProviderError {
    if (err instanceof AIProviderError) return err;

    if (err instanceof APIError) {
      const { status, message } = err;

      if (status === 429) {
        const isQuota = message?.toLowerCase().includes("quota");
        const code: AIErrorCode = isQuota ? "QUOTA_EXCEEDED" : "RATE_LIMITED";
        return new AIProviderError(
          `OpenAI ${isQuota ? "quota exceeded" : "rate limited"}`,
          this.name, code, !isQuota, err,
        );
      }
      if (status === 503 || status === 529) {
        return new AIProviderError("OpenAI overloaded / unavailable", this.name, "PROVIDER_UNAVAILABLE", true, err);
      }
      if (status && status >= 500) {
        return new AIProviderError(`OpenAI server error (${status})`, this.name, "SERVER_ERROR", true, err);
      }
      if (status === 401) {
        return new AIProviderError("OpenAI invalid API key", this.name, "QUOTA_EXCEEDED", false, err);
      }
      if (status === 400) {
        return new AIProviderError(`OpenAI bad request: ${message}`, this.name, "INVALID_RESPONSE", false, err);
      }
    }

    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("TIMEOUT")) {
      return new AIProviderError("OpenAI request timed out", this.name, "TIMEOUT", true, err);
    }

    return new AIProviderError(`OpenAI unknown error: ${msg}`, this.name, "UNKNOWN", true, err);
  }
}
