import { Router, Request, Response } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import * as paymentService from "./payment.service";
import { ok, created, badRequest, serverError, param } from "../../utils/response";
import { env } from "../../config/env";

const router = Router();

// Create commitment fee order (patient submits token request)
router.post("/commitment",
  authenticate, authorize(Role.PATIENT),
  validate(z.object({ hospitalId: z.string().cuid(), tokenId: z.string().cuid() })),
  async (req, res) => {
    try {
      const order = await paymentService.createCommitmentOrder(req.user!.userId, req.body.hospitalId, req.body.tokenId);
      created(res, { orderId: order.razorpayOrderId, amount: order.amount, keyId: env.RAZORPAY_KEY_ID });
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Create consultation fee order (after receptionist approves)
router.post("/consultation",
  authenticate, authorize(Role.PATIENT),
  validate(z.object({
    visitId: z.string().cuid(),
    tokenId: z.string().cuid(),
    hospitalId: z.string().cuid(),
    consultationFee: z.number().positive(),
    commitmentFeePaid: z.number().nonnegative().default(0),
  })),
  async (req, res) => {
    try {
      const { visitId, tokenId, hospitalId, consultationFee, commitmentFeePaid } = req.body;
      const order = await paymentService.createConsultationOrder(req.user!.userId, hospitalId, visitId, tokenId, consultationFee, commitmentFeePaid);
      created(res, { orderId: order.razorpayOrderId, amount: order.amount, keyId: env.RAZORPAY_KEY_ID });
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Cancel and process refund
router.post("/cancel/:tokenId",
  authenticate, authorize(Role.PATIENT),
  async (req, res) => {
    try {
      const result = await paymentService.processCancellation(param(req, "tokenId"), req.user!.userId);
      ok(res, result, "Cancellation processed");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Razorpay webhook (raw body, no auth)
router.post("/webhook", async (req: Request, res: Response) => {
  const sig = req.headers["x-razorpay-signature"] as string;
  const body = req.body as Buffer;

  if (!paymentService.verifyWebhookSignature(body.toString(), sig)) {
    res.status(400).json({ error: "Invalid signature" });
    return;
  }

  try {
    const event = JSON.parse(body.toString());
    if (event.event === "payment.captured") {
      const { order_id, id: payment_id } = event.payload.payment.entity;
      await paymentService.handlePaymentSuccess(order_id, payment_id);
    }
    res.json({ received: true });
  } catch {
    serverError(res);
  }
});

export default router;
