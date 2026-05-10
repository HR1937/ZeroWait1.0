import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role, QueueStatus, QueueStrategy } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import * as queueService from "./queue.service";
import { param, ok, created, badRequest, notFound } from "../../utils/response";
import { audit } from "../../utils/audit";
import { broadcastQueueUpdate, broadcastHospitalUpdate } from "../../socket/queue.socket";

const router = Router();

// Create queue (receptionist/admin)
router.post("/",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  validate(z.object({
    departmentId: z.string().cuid(),
    doctorId: z.string().cuid(),
    queueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    strategy: z.nativeEnum(QueueStrategy).optional(),
    alternatingRatio: z.number().int().min(1).max(10).optional(),
  })),
  async (req, res) => {
    try {
      const queue = await queueService.createQueue({ hospitalId: req.user!.hospitalId!, ...req.body });
      await broadcastHospitalUpdate(req.user!.hospitalId!, "queue:created", queue);
      created(res, queue, "Queue created");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Get today's queues
router.get("/today", authenticate, async (req, res) => {
  const queues = await queueService.getTodayQueues(req.user!.hospitalId!, req.query.departmentId as string);
  ok(res, queues);
});

// Get single queue with tokens
router.get("/:queueId", async (req, res) => {
  try {
    const queue = await queueService.getQueueWithTokens(param(req, "queueId"));
    ok(res, queue);
  } catch { notFound(res, "Queue not found"); }
});

// Public queue view (no PII)
router.get("/:queueId/public", async (req, res) => {
  const tokens = await queueService.getPublicQueueView(param(req, "queueId"));
  ok(res, tokens);
});

// Update queue status (receptionist/admin)
router.patch("/:queueId/status",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  validate(z.object({ status: z.nativeEnum(QueueStatus) })),
  async (req, res) => {
    try {
      const queue = await queueService.updateQueueStatus(param(req, "queueId"), req.body.status, req.user!.userId);
      await broadcastQueueUpdate(param(req, "queueId"));
      await audit({ action: `QUEUE_STATUS_${req.body.status}`, entityType: "Queue", entityId: param(req, "queueId"), actorId: req.user!.userId, actorRole: req.user!.role as Role, hospitalId: req.user!.hospitalId });
      ok(res, queue);
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Add emergency delay
router.post("/:queueId/emergency-delay",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  validate(z.object({ reason: z.string().min(5), delayMins: z.number().int().min(1).max(180) })),
  async (req, res) => {
    try {
      const delay = await queueService.addEmergencyDelay({
        queueId: param(req, "queueId"),
        addedByUserId: req.user!.userId,
        reason: req.body.reason,
        delayMins: req.body.delayMins,
      });
      await broadcastQueueUpdate(param(req, "queueId"));
      await audit({ action: "EMERGENCY_DELAY_ADDED", entityType: "Queue", entityId: param(req, "queueId"), actorId: req.user!.userId, actorRole: req.user!.role as Role, metadata: req.body, hospitalId: req.user!.hospitalId });
      created(res, delay, "Emergency delay added");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

export default router;



