import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role, TokenType } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import * as tokenService from "./token.service";
import { calculateEWT } from "./ewt.service";
import { param, ok, created, badRequest, notFound, forbidden } from "../../utils/response";
import { broadcastQueueUpdate } from "../../socket/queue.socket";
import { prisma } from "../../config/prisma";
import * as paymentService from "../payment/payment.service";
import { env } from "../../config/env";

const router = Router();

// ── ISSUE TOKEN (receptionist for walk-in, or patient for virtual) ─────────────
router.post("/",
  authenticate,
  validate(z.object({
    queueId: z.string().cuid(),
    tokenType: z.nativeEnum(TokenType).default(TokenType.WALKIN),
    purpose: z.string().max(500).optional(),
    preferredDoctorId: z.string().cuid().optional(),
    patientId: z.string().optional(), // receptionist provides for walk-in
  })),
  async (req, res) => {
    try {
      const patientId = req.body.patientId ?? req.user!.userId;
      const token = await tokenService.issueToken({
        ...req.body,
        patientId,
        issuedByUserId: req.user!.userId,
      });
      await broadcastQueueUpdate(req.body.queueId);
      created(res, token, "Token issued");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── GET PENDING TOKENS FOR HOSPITAL (receptionist) ────────────────────────────
router.get("/hospital/:hospitalId/pending",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN, Role.OWNER),
  async (req, res) => {
    try {
      const hospitalId = param(req, "hospitalId");
      const pending = await prisma.token.findMany({
        where: {
          status: { in: ["REQUESTED", "AWAITING_APPROVAL"] },
          queue: { hospitalId },
        },
        include: {
          patient: { include: { user: { select: { name: true, phone: true } } } },
          queue: {
            include: {
              doctor: { include: { user: { select: { name: true } } } },
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { issuedAt: "asc" },
      });
      ok(res, pending);
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── APPROVE TOKEN (receptionist) ──────────────────────────────────────────────
// Handles both payment modes:
//   - walkInRequiresPayment=false → directly CONFIRMED
//   - walkInRequiresPayment=true  → AWAITING_PAYMENT + Razorpay order created
router.patch("/:tokenId/approve",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  validate(z.object({
    queueId: z.string().cuid(),
    consultationFee: z.number().nonnegative().default(0),
  })),
  async (req, res) => {
    try {
      const tokenId = param(req, "tokenId");
      const { queueId, consultationFee } = req.body;

      // Fetch token and hospital feature toggles
      const token = await prisma.token.findUnique({
        where: { id: tokenId },
        include: {
          queue: { include: { hospital: { include: { featureToggle: true } } } },
          patient: { include: { user: true } },
        },
      });
      if (!token) return notFound(res, "Token not found");
      if (token.status !== "REQUESTED" && token.status !== "AWAITING_APPROVAL") {
        return badRequest(res, `Token cannot be approved in status: ${token.status}`);
      }

      const hospital = token.queue.hospital;
      const walkInRequiresPayment = hospital.featureToggle?.walkInRequiresPayment ?? false;
      const onlinePayments = hospital.featureToggle?.onlinePayments ?? true;

      // Reassign queue if needed
      if (token.queueId !== queueId) {
        await prisma.token.update({ where: { id: tokenId }, data: { queueId } });
      }

      // Get or create a visit
      let visit = await prisma.visit.findFirst({
        where: { tokens: { some: { id: tokenId } } },
      });
      if (!visit) {
        // Find/create case for this patient + department
        const dept = token.queue.departmentId;
        let caseRecord = await prisma.case.findFirst({
          where: { patientId: token.patientId, departmentId: dept, status: "active" },
        });
        if (!caseRecord) {
          const followUpDays = hospital.followUpValidityDays ?? 90;
          const validUntil = new Date();
          validUntil.setDate(validUntil.getDate() + followUpDays);
          caseRecord = await prisma.case.create({
            data: { patientId: token.patientId, departmentId: dept, hospitalId: hospital.id, validUntil },
          });
        }
        visit = await prisma.visit.create({
          data: {
            caseId: caseRecord.id,
            patientId: token.patientId,
            hospitalId: hospital.id,
            consultationFee: consultationFee || null,
            newCase: false,
          },
        });
        // Link token to visit
        await prisma.token.update({ where: { id: tokenId }, data: { visitId: visit.id } });
      }

      // Determine payment mode
      if (!walkInRequiresPayment || !onlinePayments || consultationFee === 0) {
        // Mode A: Direct confirm — payment offline
        const updated = await tokenService.approveTokenDirect(tokenId, visit.id);
        await broadcastQueueUpdate(updated.queueId);
        return ok(res, { token: updated, paymentRequired: false }, "Token approved and confirmed");
      } else {
        // Mode B: Digital payment — create Razorpay order
        const updated = await tokenService.approveToken({
          tokenId,
          consultationFee,
          visitId: visit.id,
          receptionistId: req.user!.userId,
        });

        const order = await paymentService.createConsultationOrder(
          token.patientId,
          hospital.id,
          visit.id,
          tokenId,
          consultationFee,
          0
        );

        await broadcastQueueUpdate(updated.queueId);
        return ok(res, {
          token: updated,
          paymentRequired: true,
          razorpayOrderId: order.razorpayOrderId,
          amount: order.amount,
          keyId: env.RAZORPAY_KEY_ID,
        }, "Token awaiting payment");
      }
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── DECLINE TOKEN (receptionist) ──────────────────────────────────────────────
router.patch("/:tokenId/decline",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  async (req, res) => {
    try {
      const tokenId = param(req, "tokenId");
      const token = await prisma.token.update({
        where: { id: tokenId },
        data: { status: "CANCELLED" },
      });
      await broadcastQueueUpdate(token.queueId);
      ok(res, token, "Token declined");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── GET TOKEN STATUS + EWT (patient) ──────────────────────────────────────────
router.get("/:tokenId/status", authenticate, async (req, res) => {
  try {
    const result = await tokenService.getTokenStatus(param(req, "tokenId"), req.user!.userId);
    ok(res, result);
  } catch { notFound(res, "Token not found"); }
});

// ── GET EWT FOR TOKEN NUMBER IN QUEUE ─────────────────────────────────────────
router.get("/ewt/:queueId/:tokenNo", async (req, res) => {
  try {
    const ewt = await calculateEWT(param(req, "queueId"), Number(param(req, "tokenNo")));
    ok(res, ewt);
  } catch (err: unknown) { badRequest(res, (err as Error).message); }
});

// ── CALL TOKEN (doctor) ───────────────────────────────────────────────────────
router.patch("/:queueId/call/:tokenNo",
  authenticate, authorize(Role.DOCTOR),
  async (req, res) => {
    try {
      const token = await tokenService.callToken(param(req, "queueId"), Number(param(req, "tokenNo")), req.user!.userId);
      ok(res, token, "Token called");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── COMPLETE TOKEN (doctor) ───────────────────────────────────────────────────
router.patch("/:queueId/complete/:tokenNo",
  authenticate, authorize(Role.DOCTOR),
  async (req, res) => {
    try {
      const token = await tokenService.completeToken(param(req, "queueId"), Number(param(req, "tokenNo")), req.user!.userId);
      ok(res, token, "Token completed");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── MARK NO-SHOW (receptionist) ───────────────────────────────────────────────
router.patch("/:queueId/no-show/:tokenNo",
  authenticate, authorize(Role.RECEPTIONIST, Role.ADMIN),
  async (req, res) => {
    try {
      const token = await tokenService.markNoShow(param(req, "queueId"), Number(param(req, "tokenNo")), req.user!.userId);
      await broadcastQueueUpdate(param(req, "queueId"));
      ok(res, token, "Marked as no-show");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── REQUEST TOKEN SWAP ─────────────────────────────────────────────────────────
router.post("/swap/request",
  authenticate,
  validate(z.object({
    requesterTokenId: z.string().cuid(),
    targetTokenId: z.string().cuid(),
    reason: z.string().min(10).max(200),
  })),
  async (req, res) => {
    try {
      const swap = await tokenService.requestTokenSwap(req.body);
      created(res, swap, "Swap request sent");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── RESPOND TO SWAP ───────────────────────────────────────────────────────────
router.patch("/swap/:swapId/respond",
  authenticate,
  validate(z.object({ accept: z.boolean() })),
  async (req, res) => {
    try {
      const result = await tokenService.respondToSwap(param(req, "swapId"), req.body.accept, req.user!.userId);
      ok(res, result, req.body.accept ? "Swap accepted" : "Swap rejected");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

export default router;
