import {
  AIErrorCode,
  AIGenerateTextRequest,
  AIGenerateTextResponse,
  AIProviderError,
  IAIProvider,
} from "../ai.types";
import { env } from "../../../config/env";
import { GoogleGenerativeAI, GoogleGenerativeAIError } from "@google/generative-ai";

// ── GEMINI PROVIDER ADAPTER ───────────────────────────────────────────────────
// Wraps Google Generative AI SDK. All errors are normalized into AIProviderError.

export class GeminiProvider implements IAIProvider {
  readonly name = "gemini" as const;
  readonly model: string;

  private readonly client: GoogleGenerativeAI;

  constructor() {
    this.model = env.GEMINI_MODEL;
    this.client = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  }

  async generateText(
    req: AIGenerateTextRequest,
    timeoutMs: number,
  ): Promise<AIGenerateTextResponse> {
    const t0 = Date.now();

    const fullPrompt = req.systemPrompt
      ? `${req.systemPrompt}\n\n${req.prompt}`
      : req.prompt;

    const generationConfig = {
      maxOutputTokens: req.maxTokens ?? 2048,
      temperature: req.temperature ?? 0.4,
    };

    const call = async () => {
      const genModel = this.client.getGenerativeModel({
        model: this.model,
        generationConfig,
      });
      const result = await genModel.generateContent(fullPrompt);
      return result.response.text();
    };

    let text: string;
    try {
      text = await withTimeout(call(), timeoutMs, this.name);
    } catch (err) {
      throw this.normalizeError(err);
    }

    if (!text || text.trim().length === 0) {
      throw new AIProviderError(
        "Gemini returned empty response",
        this.name,
        "INVALID_RESPONSE",
        true,
      );
    }

    const latencyMs = Date.now() - t0;
    let parsed: unknown;

    if (req.expectJson) {
      try {
        // Strip markdown code fences if present
        const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
        parsed = JSON.parse(cleaned);
      } catch {
        throw new AIProviderError(
          "Gemini response was not valid JSON",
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
        this.client
          .getGenerativeModel({ model: this.model })
          .generateContent("ping"),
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

    const msg = err instanceof Error ? err.message : String(err);

    if (msg.includes("TIMEOUT")) {
      return new AIProviderError("Gemini request timed out", this.name, "TIMEOUT", true, err);
    }

    if (err instanceof GoogleGenerativeAIError) {
      const status = (err as unknown as { status?: number }).status;
      if (status === 429) {
        return new AIProviderError("Gemini rate limit exceeded", this.name, "RATE_LIMITED", true, err);
      }
      if (status === 503) {
        return new AIProviderError("Gemini service unavailable", this.name, "PROVIDER_UNAVAILABLE", true, err);
      }
      if (status && status >= 500) {
        return new AIProviderError(`Gemini server error (${status})`, this.name, "SERVER_ERROR", true, err);
      }
      if (status === 400 || status === 422) {
        return new AIProviderError(`Gemini invalid request: ${msg}`, this.name, "INVALID_RESPONSE", false, err);
      }
      // 401 / 403 — quota / key issues → non-retryable
      if (status === 401 || status === 403) {
        return new AIProviderError("Gemini quota exceeded or invalid key", this.name, "QUOTA_EXCEEDED", false, err);
      }
    }

    if (msg.toLowerCase().includes("quota")) {
      return new AIProviderError("Gemini quota exceeded", this.name, "QUOTA_EXCEEDED", false, err);
    }
    if (msg.toLowerCase().includes("rate")) {
      return new AIProviderError("Gemini rate limited", this.name, "RATE_LIMITED", true, err);
    }

    return new AIProviderError(`Gemini unknown error: ${msg}`, this.name, "UNKNOWN", true, err);
  }
}

// ── Timeout utility ───────────────────────────────────────────────────────────
async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  provider: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new AIProviderError(`${provider} timed out after ${ms}ms`, provider as "gemini" | "openai", "TIMEOUT", true)),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export { withTimeout };
