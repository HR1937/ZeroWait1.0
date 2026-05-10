import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./middlewares/error";

// Routers
import authRouter from "./modules/auth/auth.router";
import queueRouter from "./modules/queue/queue.router";
import tokenRouter from "./modules/token/token.router";
import paymentRouter from "./modules/payment/payment.router";
import prescriptionRouter from "./modules/prescription/prescription.router";
import reviewRouter from "./modules/review/review.router";
import campRouter from "./modules/camp/camp.router";
import analyticsRouter from "./modules/analytics/analytics.router";
import adminRouter from "./modules/admin/admin.router";
import aiSummaryRouter from "./modules/ai-summary/ai-summary.router";
import aiRouter from "./modules/ai/ai.router";

const app = express();

// ── SECURITY ──────────────────────────────────────────────────────────────────
app.use(helmet());
app.set("trust proxy", 1);
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));

// ── BODY PARSING ──────────────────────────────────────────────────────────────
// Raw body for Razorpay webhook signature verification
app.use("/payments/webhook", express.raw({ type: "application/json" }));
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(compression() as express.RequestHandler);

// ── LOGGING ───────────────────────────────────────────────────────────────────
if (env.NODE_ENV !== "test") {
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
}

// ── HEALTH CHECK ──────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString(), service: "ZeroWait API" });
});

// ── ROUTES ────────────────────────────────────────────────────────────────────
app.use("/auth", authRouter);
app.use("/queues", queueRouter);
app.use("/tokens", tokenRouter);
app.use("/payments", paymentRouter);
app.use("/prescriptions", prescriptionRouter);
app.use("/reviews", reviewRouter);
app.use("/camps", campRouter);
app.use("/analytics", analyticsRouter);
app.use("/admin", adminRouter);
app.use("/ai-summary", aiSummaryRouter);
app.use("/ai", aiRouter);          // Provider health, config, test endpoints

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Route not found" });
});

// ── ERROR HANDLER ─────────────────────────────────────────────────────────────
app.use(errorHandler);

export default app;
