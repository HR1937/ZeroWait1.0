import { z } from "zod";
import dotenv from "dotenv";
dotenv.config();

// ─────────────────────────────────────────────────────────────────────────────
//  Environment variable schema — validated at startup.
//  If any required variable is missing or invalid, the process exits.
//  Group: [Server] [Database] [Cache] [Auth] [AI] [Payment] [Comms] [Platform]
// ─────────────────────────────────────────────────────────────────────────────

const envSchema = z.object({

  // ── Server ──────────────────────────────────────────────────────────────────
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT:     z.string().default("5000"),

  // ── Database (Neon / PostgreSQL) ────────────────────────────────────────────
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // ── Cache / Pub-Sub (Redis) ─────────────────────────────────────────────────
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),

  // ── Authentication ──────────────────────────────────────────────────────────
  JWT_SECRET:          z.string().min(32, "JWT_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET:  z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  JWT_ACCESS_EXPIRY:   z.string().default("15m"),
  JWT_REFRESH_EXPIRY:  z.string().default("180d"),

  // ── Google OAuth ────────────────────────────────────────────────────────────
  GOOGLE_CLIENT_ID:     z.string().min(1, "GOOGLE_CLIENT_ID is required"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET is required"),
  GOOGLE_CALLBACK_URL:  z.string().url("GOOGLE_CALLBACK_URL must be a valid URL"),

  // ── AI — Primary provider (Gemini) ──────────────────────────────────────────
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required"),
  GEMINI_MODEL:   z.string().default("gemini-1.5-flash"),

  // ── AI — Fallback provider (OpenAI) ────────────────────────────────────────
  // OPENAI_API_KEY is optional in dev; validation handled at runtime if used.
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_MODEL:   z.string().default("gpt-4o-mini"),

  // ── AI — Provider routing ───────────────────────────────────────────────────
  PRIMARY_LLM_PROVIDER:  z.enum(["gemini", "openai"]).default("gemini"),
  FALLBACK_LLM_PROVIDER: z.enum(["gemini", "openai"]).default("openai"),

  // ── AI — Performance tuning ─────────────────────────────────────────────────
  /** Per-request hard timeout (ms) before a provider is considered failed */
  AI_REQUEST_TIMEOUT_MS:        z.string().transform(Number).default("30000"),
  /** Max retries on a single provider before switching to fallback */
  AI_MAX_RETRIES_PER_PROVIDER:  z.string().transform(Number).default("2"),

  // ── Payment (Razorpay) ──────────────────────────────────────────────────────
  RAZORPAY_KEY_ID:       z.string().min(1, "RAZORPAY_KEY_ID is required"),
  RAZORPAY_KEY_SECRET:   z.string().min(1, "RAZORPAY_KEY_SECRET is required"),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1, "RAZORPAY_WEBHOOK_SECRET is required"),

  // ── Communications (Twilio SMS) ─────────────────────────────────────────────
  TWILIO_ACCOUNT_SID: z.string().min(1, "TWILIO_ACCOUNT_SID is required"),
  TWILIO_AUTH_TOKEN:  z.string().min(1, "TWILIO_AUTH_TOKEN is required"),
  TWILIO_PHONE:       z.string().min(1, "TWILIO_PHONE is required"),

  // ── TTS (ElevenLabs) ────────────────────────────────────────────────────────
  ELEVENLABS_API_KEY: z.string().min(1, "ELEVENLABS_API_KEY is required"),

  // ── Maps ────────────────────────────────────────────────────────────────────
  GOOGLE_MAPS_API_KEY: z.string().min(1, "GOOGLE_MAPS_API_KEY is required"),

  // ── Platform business rules ─────────────────────────────────────────────────
  /** ZeroWait platform fee percentage charged on each online booking */
  PLATFORM_FEE_PERCENT:           z.string().transform(Number).default("4"),
  /** Upfront commitment fee charged to hold a token (INR) */
  COMMITMENT_FEE_INR:             z.string().transform(Number).default("25"),
  /** Hours after receptionist approval before payment link expires */
  PAYMENT_DEADLINE_HOURS:         z.string().transform(Number).default("3"),
  /** EWT change must exceed this many minutes to trigger a patient notification */
  EWT_NOTIFY_THRESHOLD_MINUTES:   z.string().transform(Number).default("15"),

  // ── URLs ────────────────────────────────────────────────────────────────────
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),

});

// ── Validation ────────────────────────────────────────────────────────────────
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("\n❌  ZeroWait API — invalid environment variables:\n");
  parsed.error.issues.forEach(i =>
    console.error(`   ${i.path.join(".")}: ${i.message}`)
  );
  console.error("\nFix the above values in apps/api/.env and restart.\n");
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
