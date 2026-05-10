import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { param, ok } from "../../utils/response";
import { startOfDay, endOfDay, subDays, startOfWeek, startOfMonth } from "./analytics.helpers";

const router = Router();

router.get("/hospital/:hospitalId",
  authenticate, authorize(Role.OWNER, Role.ADMIN),
  async (req, res) => {
    const { period = "today" } = req.query as { period: string };
    const hospitalId = param(req, "hospitalId");

    const { from, to } = getPeriodRange(period);

    const [tokenStats, avgConsult, noShowRate, peakHours, doctorStats, reviewStats] = await Promise.all([
      // Total tokens by status
      prisma.token.groupBy({
        by: ["status"],
        where: { queue: { hospitalId, queueDate: { gte: from, lte: to } } },
        _count: { id: true },
      }),
      // Avg consultation time (mins)
      prisma.$queryRaw<[{ avg_mins: number }]>`
        SELECT AVG(EXTRACT(EPOCH FROM (completed_at - called_at)) / 60) as avg_mins
        FROM tokens t
        JOIN queues q ON t.queue_id = q.id
        WHERE q.hospital_id = ${hospitalId}
          AND t.called_at IS NOT NULL
          AND t.completed_at IS NOT NULL
          AND t.created_at >= ${from}
      `,
      // No-show rate
      prisma.token.count({ where: { queue: { hospitalId }, status: "NO_SHOW", createdAt: { gte: from, lte: to } } }),
      // Tokens per hour (peak analysis)
      prisma.$queryRaw<Array<{ hour: number; count: bigint }>>`
        SELECT EXTRACT(HOUR FROM issued_at) as hour, COUNT(*) as count
        FROM tokens t
        JOIN queues q ON t.queue_id = q.id
        WHERE q.hospital_id = ${hospitalId}
          AND t.issued_at >= ${from}
        GROUP BY hour ORDER BY hour
      `,
      // Per doctor stats — group by queueId (doctor is tied to queue)
      prisma.token.groupBy({
        by: ["queueId"],
        where: { queue: { hospitalId, queueDate: { gte: from, lte: to } } },
        _count: { id: true },
      }),
      // Review stats — Review.hospitalId is a direct field
      prisma.review.aggregate({
        where: { hospitalId },
        _avg: { rating: true },
        _count: { id: true },
      }),
    ]);

    ok(res, { tokenStats, avgConsultMins: avgConsult[0]?.avg_mins ?? 0, noShowCount: noShowRate, peakHours, reviewStats });
  }
);

function getPeriodRange(period: string): { from: Date; to: Date } {
  const now = new Date();
  switch (period) {
    case "week": return { from: startOfWeek(now), to: now };
    case "month": return { from: startOfMonth(now), to: now };
    default: return { from: startOfDay(now), to: endOfDay(now) };
  }
}

export default router;



