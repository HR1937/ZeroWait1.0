import Razorpay from "razorpay";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { PaymentType, PaymentStatus, TokenStatus, CancellationTier } from "@prisma/client";
import crypto from "crypto";
import { confirmToken } from "../token/token.service";
import { sendSMS } from "../notification/notification.service";
import { audit } from "../../utils/audit";

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});

// ── COMMITMENT FEE ORDER ──────────────────────────────────────────────────────

export async function createCommitmentOrder(patientId: string, hospitalId: string, tokenId: string) {
  const idempotencyKey = `commit_${patientId}_${hospitalId}_${tokenId}`;

  // Prevent duplicate
  const existing = await prisma.payment.findUnique({ where: { idempotencyKey } });
  if (existing) return existing;

  const amountPaisa = Math.round(env.COMMITMENT_FEE_INR * 100);
  const order = await razorpay.orders.create({
    amount: amountPaisa,
    currency: "INR",
    receipt: idempotencyKey,
    notes: { type: "commitment", patientId, hospitalId, tokenId },
  });

  return prisma.payment.create({
    data: {
      tokenId,
      patientId,
      hospitalId,
      type: PaymentType.COMMITMENT,
      status: PaymentStatus.PENDING,
      amount: env.COMMITMENT_FEE_INR,
      platformFee: env.COMMITMENT_FEE_INR,
      razorpayOrderId: order.id,
      idempotencyKey,
      expiresAt: new Date(Date.now() + env.PAYMENT_DEADLINE_HOURS * 3600000),
    },
  });
}

// ── CONSULTATION FEE ORDER ────────────────────────────────────────────────────

export async function createConsultationOrder(
  patientId: string,
  hospitalId: string,
  visitId: string,
  tokenId: string,
  consultationFee: number,
  commitmentFeeAlreadyPaid: number
) {
  const remaining = Math.max(0, consultationFee - commitmentFeeAlreadyPaid);
  const idempotencyKey = `consult_${visitId}`;

  const existing = await prisma.payment.findUnique({ where: { idempotencyKey } });
  if (existing) return existing;

  const platformFee = (consultationFee * env.PLATFORM_FEE_PERCENT) / 100;
  const hospitalAmount = consultationFee - platformFee;

  const order = await razorpay.orders.create({
    amount: Math.round(remaining * 100),
    currency: "INR",
    receipt: idempotencyKey,
    notes: { type: "consultation", patientId, hospitalId, visitId },
  });

  return prisma.payment.create({
    data: {
      visitId,
      tokenId,
      patientId,
      hospitalId,
      type: PaymentType.CONSULTATION,
      status: PaymentStatus.PENDING,
      amount: remaining,
      platformFee,
      hospitalAmount,
      razorpayOrderId: order.id,
      idempotencyKey,
      expiresAt: new Date(Date.now() + env.PAYMENT_DEADLINE_HOURS * 3600000),
    },
  });
}

// ── VERIFY RAZORPAY WEBHOOK ───────────────────────────────────────────────────

export function verifyWebhookSignature(body: string, signature: string): boolean {
  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

// ── HANDLE PAYMENT SUCCESS ────────────────────────────────────────────────────

export async function handlePaymentSuccess(razorpayOrderId: string, razorpayPaymentId: string) {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId },
    include: { token: { include: { patient: { include: { user: true } } } } },
  });
  if (!payment || payment.status === PaymentStatus.PAID) return;

  await prisma.payment.update({
    where: { id: payment.id },
    data: { status: PaymentStatus.PAID, razorpayPaymentId, paidAt: new Date() },
  });

  if (payment.type === PaymentType.CONSULTATION && payment.tokenId) {
    await confirmToken(payment.tokenId);

    // Send SMS confirmation
    const phone = payment.token?.patient?.user?.phone;
    if (phone) {
      const token = payment.token;
      await sendSMS(
        phone,
        `ZeroWait: Payment confirmed! Token #${token?.tokenNo}, Access Code: ${token?.publicAccessCode}. Show this to the receptionist.`
      );
    }
  }

  await audit({ action: "PAYMENT_SUCCESS", entityType: "Payment", entityId: payment.id });
}

// ── CANCELLATION & REFUND ─────────────────────────────────────────────────────

export async function processCancellation(tokenId: string, patientId: string) {
  const consultPayment = await prisma.payment.findFirst({
    where: { tokenId, type: PaymentType.CONSULTATION, status: PaymentStatus.PAID },
    include: { token: { include: { queue: true } } },
  });
  if (!consultPayment) throw new Error("No paid consultation found to cancel");

  const hoursUntilToken = consultPayment.token?.queue
    ? getHoursUntilToken(consultPayment.token.queue.queueDate)
    : 0;

  let tier: CancellationTier;
  let refundAmount: number;
  const totalPaid = Number(consultPayment.amount);
  const platformFee = Number(consultPayment.platformFee ?? 0);
  const hospitalAmount = Number(consultPayment.hospitalAmount ?? 0);

  if (hoursUntilToken > 24) {
    tier = CancellationTier.FULL_REFUND;
    refundAmount = totalPaid; // full refund
  } else if (hoursUntilToken >= 4) {
    tier = CancellationTier.PARTIAL_REFUND;
    const hospitalCancellationFee = hospitalAmount * 0.25;
    refundAmount = totalPaid - platformFee - hospitalCancellationFee;
  } else {
    tier = CancellationTier.NO_REFUND;
    const hospitalCancellationFee = hospitalAmount * 0.5;
    refundAmount = Math.max(0, totalPaid - platformFee - hospitalCancellationFee);
  }

  // Process refund via Razorpay
  let razorpayRefundId: string | undefined;
  if (refundAmount > 0 && consultPayment.razorpayPaymentId) {
    const refund = await razorpay.payments.refund(consultPayment.razorpayPaymentId, {
      amount: Math.round(refundAmount * 100),
      notes: { reason: "patient_cancellation", tier },
    });
    razorpayRefundId = refund.id;
  }

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: consultPayment.id },
      data: {
        status: refundAmount === totalPaid ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
        refundAmount,
        razorpayRefundId,
        cancellationTier: tier,
        refundedAt: new Date(),
      },
    }),
    prisma.token.update({
      where: { id: tokenId },
      data: { status: TokenStatus.CANCELLED },
    }),
  ]);

  await audit({ action: "CANCELLATION_PROCESSED", entityType: "Token", entityId: tokenId, metadata: { tier, refundAmount } });
  return { tier, refundAmount };
}

function getHoursUntilToken(queueDate: Date): number {
  return (queueDate.getTime() - Date.now()) / 3600000;
}
