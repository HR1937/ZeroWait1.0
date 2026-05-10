import { Router } from "express";
import { aiService } from "./ai.service";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { ok, serverError } from "../../utils/response";

const router = Router();

// ── GET /ai/health ── public liveness (doesn't call providers)
router.get("/health", (_req, res) => {
  const status = aiService.getHealthStatus();
  const config = aiService.getConfig();
  const allHealthy = Object.values(status).every(Boolean);

  res.status(allHealthy ? 200 : 207).json({
    ok: allHealthy,
    providers: config.providers.map(p => ({
      name: p.name,
      model: p.model,
      healthy: p.healthy,
    })),
    primary: config.primaryProvider,
    fallback: config.fallbackProvider,
  });
});

// ── POST /ai/health/check ── admin-only live check (actually calls providers)
router.post("/health/check", authenticate, authorize(Role.ADMIN), async (_req, res) => {
  try {
    const results = await aiService.checkAllProviders();
    ok(res, results, "Health check complete");
  } catch (err) {
    serverError(res, (err as Error).message);
  }
});

// ── GET /ai/config ── admin only
router.get("/config", authenticate, authorize(Role.ADMIN), (_req, res) => {
  ok(res, aiService.getConfig());
});

// ── POST /ai/test ── admin only — send a test prompt to verify connectivity
router.post("/test", authenticate, authorize(Role.ADMIN), async (req, res) => {
  try {
    const prompt = (req.body.prompt as string) ?? "Respond with exactly: OK";
    const result = await aiService.generateText({ prompt, maxTokens: 20 });
    ok(res, {
      text: result.text,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      isFallback: result.isFallback,
    });
  } catch (err) {
    serverError(res, (err as Error).message);
  }
});

export default router;
