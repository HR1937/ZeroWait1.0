import { prisma } from "../../config/prisma";
import { TokenStatus, TokenType, Role } from "@prisma/client";
import { calculateEWT, shouldNotifyEWTChange } from "./ewt.service";
import { invalidateQueueCache } from "../queue/queue.service";
import { sendSMS } from "../notification/notification.service";
import { audit } from "../../utils/audit";
import crypto from "crypto";
import { env } from "../../config/env";

// ── HELPERS ───────────────────────────────────────────────────────────────────

function generatePublicAccessCode(): string {
  return crypto.randomBytes(3).toString("hex").toUpperCase(); // e.g. "A3F9B1"
}

function hashAccessCode(raw: string): string {
  return crypto.createHash("sha256").update(raw + env.JWT_SECRET).digest("hex");
}

// ── ISSUE TOKEN (race-safe) ───────────────────────────────────────────────────

export async function issueToken(data: {
  queueId: string;
  patientId: string;
  tokenType: TokenType;
  purpose?: string;
  preferredDoctorId?: string;
  issuedByUserId: string;
}) {
  const publicCode = generatePublicAccessCode();
  const hashedCode = hashAccessCode(publicCode);

  return prisma.$transaction(async (tx) => {
    // Lock queue row to prevent concurrent token number collisions
    await tx.$executeRaw`SELECT id FROM queues WHERE id = ${data.queueId} FOR UPDATE`;

    const queue = await tx.queue.findUnique({ where: { id: data.queueId } });
    if (!queue) throw new Error("Queue not found");
    if (queue.status === "CLOSED" || queue.status === "COMPLETED") {
      throw new Error("Queue is no longer accepting tokens");
    }

    // Next token number
    const lastToken = await tx.token.findFirst({
      where: { queueId: data.queueId },
      orderBy: { tokenNo: "desc" },
      select: { tokenNo: true },
    });
    const tokenNo = (lastToken?.tokenNo ?? 0) + 1;

    const token = await tx.token.create({
      data: {
        queueId: data.queueId,
        patientId: data.patientId,
        tokenNo,
        tokenType: data.tokenType,
        status: data.tokenType === TokenType.WALKIN ? TokenStatus.CONFIRMED : TokenStatus.REQUESTED,
        accessCode: hashedCode,
        publicAccessCode: publicCode,
        purpose: data.purpose,
        preferredDoctorId: data.preferredDoctorId,
      },
    });

    return { ...token, rawAccessCode: publicCode };
  });
}

// ── APPROVE TOKEN (receptionist) ─────────────────────────────────────────────

export async function approveToken(data: {
  tokenId: string;
  consultationFee: number;
  visitId: string;
  receptionistId: string;
}) {
  const deadline = new Date();
  deadline.setHours(deadline.getHours() + env.PAYMENT_DEADLINE_HOURS);

  const token = await prisma.token.update({
    where: { id: data.tokenId },
    data: {
      status: TokenStatus.AWAITING_PAYMENT,
      visitId: data.visitId,
      paymentDeadline: deadline,
    },
    include: { patient: { include: { user: true } } },
  });

  await invalidateQueueCache(token.queueId);
  return token;
}

// ── APPROVE TOKEN — DIRECT CONFIRM (offline payment / mode A) ─────────────────

export async function approveTokenDirect(tokenId: string, visitId: string) {
  const token = await prisma.token.update({
    where: { id: tokenId },
    data: {
      status: TokenStatus.CONFIRMED,
      visitId,
    },
    include: { patient: { include: { user: true } } },
  });
  await invalidateQueueCache(token.queueId);
  return token;
}

// ── CONFIRM TOKEN AFTER PAYMENT ───────────────────────────────────────────────

export async function confirmToken(tokenId: string) {
  const token = await prisma.token.update({
    where: { id: tokenId },
    data: { status: TokenStatus.CONFIRMED },
    include: { patient: { include: { user: true } } },
  });
  await invalidateQueueCache(token.queueId);
  return token;
}

// ── CALL TOKEN (doctor) ───────────────────────────────────────────────────────

export async function callToken(queueId: string, tokenNo: number, doctorId: string) {
  const queue = await prisma.queue.findUnique({ where: { id: queueId }, select: { doctorId: true } });
  if (!queue || queue.doctorId !== doctorId) throw new Error("Unauthorized");

  const token = await prisma.token.update({
    where: { queueId_tokenNo: { queueId, tokenNo } },
    data: { status: TokenStatus.ACTIVE, calledAt: new Date() },
  });

  await invalidateQueueCache(queueId);

  // Notify next patient(s) via EWT update
  await triggerEWTBroadcast(queueId);

  await audit({ action: "TOKEN_CALLED", entityType: "Token", entityId: token.id, actorId: doctorId, actorRole: Role.DOCTOR });
  return token;
}

// ── COMPLETE TOKEN ────────────────────────────────────────────────────────────

export async function completeToken(queueId: string, tokenNo: number, doctorId: string) {
  const queue = await prisma.queue.findUnique({ where: { id: queueId }, select: { doctorId: true } });
  if (!queue || queue.doctorId !== doctorId) throw new Error("Unauthorized");

  const token = await prisma.token.update({
    where: { queueId_tokenNo: { queueId, tokenNo } },
    data: { status: TokenStatus.COMPLETED, completedAt: new Date() },
    include: { visit: { select: { id: true } } },
  });

  await invalidateQueueCache(queueId);
  await triggerEWTBroadcast(queueId);

  await audit({ action: "TOKEN_COMPLETED", entityType: "Token", entityId: token.id, actorId: doctorId, actorRole: Role.DOCTOR });
  return token;
}

// ── MARK NO-SHOW ──────────────────────────────────────────────────────────────

export async function markNoShow(queueId: string, tokenNo: number, receptionistId: string) {
  const token = await prisma.token.update({
    where: { queueId_tokenNo: { queueId, tokenNo } },
    data: { status: TokenStatus.NO_SHOW, noShowAt: new Date() },
  });
  await invalidateQueueCache(queueId);
  return token;
}

// ── TOKEN SWAP REQUEST ────────────────────────────────────────────────────────

export async function requestTokenSwap(data: {
  requesterTokenId: string;
  targetTokenId: string;
  reason: string;
}) {
  const [req, tgt] = await Promise.all([
    prisma.token.findUnique({ where: { id: data.requesterTokenId }, select: { queueId: true, tokenNo: true, status: true, patientId: true } }),
    prisma.token.findUnique({ where: { id: data.targetTokenId }, select: { queueId: true, tokenNo: true, status: true } }),
  ]);

  if (!req || !tgt) throw new Error("Token not found");
  if (req.queueId !== tgt.queueId) throw new Error("Can only swap within same queue");
  if (req.status !== TokenStatus.CONFIRMED || tgt.status !== TokenStatus.CONFIRMED) throw new Error("Both tokens must be confirmed");

  const existingSwap = await prisma.tokenSwapRequest.findFirst({
    where: { requesterTokenId: data.requesterTokenId, status: "PENDING" },
  });
  if (existingSwap) throw new Error("A swap request is already pending for your token");

  // Cutoff = 30 min before the earlier token's estimated time
  const earlierTokenNo = Math.min(req.tokenNo, tgt.tokenNo);
  const ewt = await calculateEWT(req.queueId, earlierTokenNo);
  const expiresAt = ewt.estimatedTimestamp
    ? new Date(ewt.estimatedTimestamp.getTime() - 30 * 60000)
    : new Date(Date.now() + 60 * 60000);

  return prisma.tokenSwapRequest.create({
    data: {
      requesterTokenId: data.requesterTokenId,
      targetTokenId: data.targetTokenId,
      reason: data.reason,
      expiresAt,
    },
  });
}

// ── RESPOND TO SWAP ───────────────────────────────────────────────────────────

export async function respondToSwap(swapId: string, accept: boolean, responderId: string) {
  const swap = await prisma.tokenSwapRequest.findUnique({
    where: { id: swapId },
    include: {
      requesterToken: true,
      targetToken: true,
    },
  });
  if (!swap) throw new Error("Swap request not found");
  if (swap.status !== "PENDING") throw new Error("Swap request already resolved");
  if (swap.expiresAt < new Date()) throw new Error("Swap request expired");

  if (!accept) {
    return prisma.tokenSwapRequest.update({
      where: { id: swapId },
      data: { status: "REJECTED", resolvedAt: new Date() },
    });
  }

  // Execute swap — token numbers swap, access codes NEVER swap
  return prisma.$transaction(async (tx) => {
    const { requesterToken: rt, targetToken: tt } = swap;
    const tempNo = -1; // temporary to avoid unique constraint

    await tx.token.update({ where: { id: rt.id }, data: { tokenNo: tempNo } });
    await tx.token.update({ where: { id: tt.id }, data: { tokenNo: rt.tokenNo, isSwapped: true, originalTokenNo: tt.tokenNo } });
    await tx.token.update({ where: { id: rt.id }, data: { tokenNo: tt.tokenNo, isSwapped: true, originalTokenNo: rt.tokenNo } });

    await tx.tokenSwapRequest.update({
      where: { id: swapId },
      data: { status: "ACCEPTED", resolvedAt: new Date() },
    });

    await invalidateQueueCache(rt.queueId);
    return { swapped: true };
  });
}

// ── BROADCAST EWT UPDATE via import ──────────────────────────────────────────

async function triggerEWTBroadcast(queueId: string) {
  // Imported lazily to avoid circular dependency with socket module
  const { broadcastQueueUpdate } = await import("../../socket/queue.socket");
  await broadcastQueueUpdate(queueId);
}

// ── GET TOKEN STATUS ─────────────────────────────────────────────────────────

export async function getTokenStatus(tokenId: string, patientId: string) {
  const token = await prisma.token.findFirst({
    where: { id: tokenId, patientId },
    include: {
      queue: {
        include: {
          doctor: { include: { user: { select: { name: true } } } },
          department: { select: { name: true } },
        },
      },
    },
  });
  if (!token) throw new Error("Token not found");

  const ewt = await calculateEWT(token.queueId, token.tokenNo);
  return { token, ewt };
}
