import axios from "axios";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { Router, Request } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { ok, created, badRequest } from "../../utils/response";
import { aiService } from "../ai/ai.service";

// req.params type is string|string[] — cast to string for Prisma
const p = (req: Request, key: string) => req.params[key] as string;

const router = Router();

// ── START SUMMARY SESSION ─────────────────────────────────────────────────────
router.post("/start",
  authenticate, authorize(Role.DOCTOR),
  validate(z.object({
    visitId: z.string().cuid(),
    language: z.enum(["en", "hi", "gu"]).default("en"),
  })),
  async (req, res) => {
    try {
      const { visitId, language } = req.body;
      const existing = await prisma.aiSummary.findUnique({ where: { visitId } });
      if (existing) return ok(res, existing, "Summary session already active");

      const summary = await prisma.aiSummary.create({
        data: { visitId, doctorId: req.user!.userId, language, status: "PENDING" },
      });
      created(res, summary, "Summary session started");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── PROCESS TRANSCRIPT → AI SUMMARY ──────────────────────────────────────────
// Uses the centralized AIService (Gemini → OpenAI fallback).
router.post("/process/:visitId",
  authenticate, authorize(Role.DOCTOR),
  validate(z.object({
    transcript: z.string().min(10),
    language: z.enum(["en", "hi", "gu"]).default("en"),
  })),
  async (req, res) => {
    try {
      await prisma.aiSummary.update({
        where: { visitId: p(req, "visitId") },
        data: { status: "PROCESSING", rawTranscript: req.body.transcript },
      });

      // ── Step 1: Translate if needed ──────────────────────────────────────
      let textToSummarize = req.body.transcript;
      if (req.body.language !== "en") {
        textToSummarize = await translateText(req.body.transcript, req.body.language);
      }

      // ── Step 2: Summarize via AIService ──────────────────────────────────
      const systemPrompt = `You are a medical consultation summarizer. 
IMPORTANT: Do NOT provide any diagnosis. Only summarize what was discussed.
Extract: 1) Main symptoms mentioned 2) Doctor's observations 3) Recommendations given.
Keep it brief, professional, and factual.`;

      const summaryResult = await aiService.generateText({
        systemPrompt,
        prompt: `Summarize the following doctor-patient conversation:\n\n${textToSummarize}`,
        temperature: 0.3,
        maxTokens: 1024,
      });

      console.log(`[AI-Summary] Summarized via ${summaryResult.provider} (${summaryResult.latencyMs}ms)${summaryResult.isFallback ? " [FALLBACK]" : ""}`);

      // ── Step 3: Extract symptoms list ─────────────────────────────────────
      let symptoms: string[] = [];
      try {
        const symptomsResult = await aiService.generateJSON<string[]>({
          systemPrompt: "You are a symptom extractor. Return ONLY a JSON array of symptom strings.",
          prompt: `List only the symptoms mentioned in this text as a JSON array of strings:\n\n${textToSummarize}`,
          maxTokens: 256,
        });
        symptoms = Array.isArray(symptomsResult) ? symptomsResult : [];
      } catch (err) {
        // Symptoms extraction is non-critical — log and continue
        console.warn("[AI-Summary] Symptom extraction failed:", (err as Error).message);
      }

      await prisma.aiSummary.update({
        where: { visitId: p(req, "visitId") },
        data: {
          status: "COMPLETED",
          translatedText: textToSummarize,
          summaryText: summaryResult.text,
          symptomsListed: symptoms,
          rawTranscript: null,   // PII hygiene — delete raw after processing
        },
      });

      const updated = await prisma.aiSummary.findUnique({ where: { visitId: p(req, "visitId") } });
      ok(res, updated, "Summary processed");
    } catch (err) {
      await prisma.aiSummary.update({
        where: { visitId: p(req, "visitId") },
        data: { status: "FAILED", processingError: (err as Error).message },
      });
      badRequest(res, "Summary processing failed: " + (err as Error).message);
    }
  }
);

// ── GET SUMMARY ───────────────────────────────────────────────────────────────
router.get("/:visitId", authenticate, async (req, res) => {
  const summary = await prisma.aiSummary.findUnique({ where: { visitId: p(req, "visitId") } });
  ok(res, summary);
});

// ── TTS PLAYBACK (ElevenLabs — not part of AI abstraction) ───────────────────
router.post("/tts/:visitId",
  authenticate, authorize(Role.DOCTOR),
  async (req, res) => {
    try {
      const summary = await prisma.aiSummary.findUnique({ where: { visitId: p(req, "visitId") } });
      if (!summary?.summaryText) return badRequest(res, "No summary available");

      const response = await axios.post(
        "https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM",
        {
          text: summary.summaryText,
          model_id: "eleven_monolingual_v1",
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        },
        {
          headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
          responseType: "arraybuffer",
          timeout: 20000,
        }
      );

      res.set({ "Content-Type": "audio/mpeg", "Content-Length": (response.data as Buffer).length });
      res.send(Buffer.from(response.data as Buffer));
    } catch (err: unknown) {
      badRequest(res, "TTS failed: " + (err as Error).message);
    }
  }
);

// ── TRANSLATE HELPER (uses AIService) ────────────────────────────────────────
async function translateText(text: string, fromLang: string): Promise<string> {
  const langNames: Record<string, string> = { hi: "Hindi", gu: "Gujarati" };
  const result = await aiService.generateText({
    systemPrompt: "You are a medical translator. Return only the translation, no commentary.",
    prompt: `Translate the following ${langNames[fromLang] ?? fromLang} text to English. Return only the translation.\n\n${text}`,
    temperature: 0.1,
    maxTokens: 2048,
  });
  return result.text;
}

export default router;
