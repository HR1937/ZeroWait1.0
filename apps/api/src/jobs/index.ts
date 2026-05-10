import cron from "node-cron";
import { prisma } from "../config/prisma";
import { TokenStatus, PaymentStatus } from "@prisma/client";
import { env } from "../config/env";

export function startJobs(): void {
  console.log("⏰  Starting background jobs...");

  // ── PAYMENT EXPIRY (every 15 minutes) ────────────────────────────────────────
  cron.schedule("*/15 * * * *", async () => {
    try {
      const expired = await prisma.payment.findMany({
        where: {
          status: PaymentStatus.PENDING,
          expiresAt: { lt: new Date() },
          type: "CONSULTATION",
        },
        include: { token: true },
      });

      for (const payment of expired) {
        await prisma.$transaction([
          prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED } }),
          ...(payment.tokenId ? [
            prisma.token.update({ where: { id: payment.tokenId }, data: { status: TokenStatus.EXPIRED } }),
          ] : []),
        ]);
        console.log(`[Job] Payment expired: ${payment.id}, token released`);
      }
    } catch (err) { console.error("[Job] Payment expiry failed:", err); }
  });

  // ── DAILY QUEUE CLEANUP (midnight) ───────────────────────────────────────────
  cron.schedule("0 0 * * *", async () => {
    try {
      // Close any queues that were left ACTIVE from yesterday
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      await prisma.queue.updateMany({
        where: {
          queueDate: { gte: yesterday, lt: today },
          status: { in: ["ACTIVE", "PAUSED", "DELAYED", "EMERGENCY"] },
        },
        data: { status: "COMPLETED", closedAt: new Date() },
      });
      console.log("[Job] Daily queue cleanup complete");
    } catch (err) { console.error("[Job] Queue cleanup failed:", err); }
  });

  // ── TOKEN NO-SHOW DETECTION (every 30 minutes) ────────────────────────────────
  cron.schedule("*/30 * * * *", async () => {
    try {
      // If a token was called > 15 mins ago and still ACTIVE, it might be a no-show
      const cutoff = new Date(Date.now() - 15 * 60000);
      const stuckTokens = await prisma.token.findMany({
        where: { status: TokenStatus.ACTIVE, calledAt: { lt: cutoff } },
        select: { id: true, queueId: true, tokenNo: true },
      });
      if (stuckTokens.length > 0) {
        console.log(`[Job] Found ${stuckTokens.length} potentially stuck active tokens`);
        // Don't auto-mark — receptionist decision required. Just log.
      }
    } catch (err) { console.error("[Job] No-show detection failed:", err); }
  });

  // ── CLEANUP OLD REFRESH TOKENS (weekly) ───────────────────────────────────────
  cron.schedule("0 2 * * 0", async () => {
    try {
      const result = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      console.log(`[Job] Cleaned ${result.count} expired refresh tokens`);
    } catch (err) { console.error("[Job] Refresh token cleanup failed:", err); }
  });

  console.log("✅  Background jobs scheduled");
}
