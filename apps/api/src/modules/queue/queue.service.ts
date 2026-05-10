import { prisma } from "../../config/prisma";
import { getRedis, RedisKeys, CACHE_TTL } from "../../config/redis";
import { QueueStatus, QueueStrategy, TokenStatus } from "@prisma/client";
import { env } from "../../config/env";

// ── CREATE QUEUE ─────────────────────────────────────────────────────────────

export async function createQueue(data: {
  hospitalId: string;
  departmentId: string;
  doctorId: string;
  queueDate: string; // YYYY-MM-DD
  strategy?: QueueStrategy;
  alternatingRatio?: number;
}) {
  const date = new Date(data.queueDate);

  const existing = await prisma.queue.findUnique({
    where: { doctorId_queueDate: { doctorId: data.doctorId, queueDate: date } },
  });
  if (existing) throw new Error("Queue already exists for this doctor on this date");

  const queue = await prisma.queue.create({
    data: {
      hospitalId: data.hospitalId,
      departmentId: data.departmentId,
      doctorId: data.doctorId,
      queueDate: date,
      strategy: data.strategy ?? QueueStrategy.FIFO,
      alternatingRatio: data.alternatingRatio ?? 3,
      openedAt: new Date(),
    },
    include: { doctor: { include: { user: true } }, department: true },
  });

  await invalidateQueueCache(queue.id);
  return queue;
}

// ── GET QUEUE WITH TOKENS ─────────────────────────────────────────────────────

export async function getQueueWithTokens(queueId: string) {
  const redis = getRedis();
  const cached = await redis.get(RedisKeys.queueState(queueId));
  if (cached) return JSON.parse(cached);

  const queue = await prisma.queue.findUnique({
    where: { id: queueId },
    include: {
      doctor: { include: { user: true, breaks: true } },
      department: true,
      tokens: {
        where: { status: { in: [TokenStatus.CONFIRMED, TokenStatus.ACTIVE, TokenStatus.AWAITING_PAYMENT] } },
        orderBy: { tokenNo: "asc" },
        select: { id: true, tokenNo: true, tokenType: true, status: true, issuedAt: true, calledAt: true },
      },
      emergencyDelays: { orderBy: { addedAt: "desc" }, take: 1 },
    },
  });
  if (!queue) throw new Error("Queue not found");

  await redis.setex(RedisKeys.queueState(queueId), CACHE_TTL.queueState, JSON.stringify(queue));
  return queue;
}

// ── UPDATE QUEUE STATUS ───────────────────────────────────────────────────────

export async function updateQueueStatus(
  queueId: string,
  status: QueueStatus,
  actorId: string
) {
  const queue = await prisma.queue.update({
    where: { id: queueId },
    data: {
      status,
      closedAt: status === QueueStatus.CLOSED || status === QueueStatus.COMPLETED ? new Date() : undefined,
      version: { increment: 1 },
    },
  });
  await invalidateQueueCache(queueId);
  return queue;
}

// ── ADD EMERGENCY DELAY ───────────────────────────────────────────────────────

export async function addEmergencyDelay(data: {
  queueId: string;
  addedByUserId: string;
  reason: string;
  delayMins: number;
}) {
  const [delay] = await prisma.$transaction([
    prisma.emergencyDelay.create({ data }),
    prisma.queue.update({
      where: { id: data.queueId },
      data: { totalEmergencyDelayMins: { increment: data.delayMins }, version: { increment: 1 } },
    }),
  ]);

  await invalidateQueueCache(data.queueId);
  return delay;
}

// ── GET TODAY'S QUEUES FOR HOSPITAL ──────────────────────────────────────────

export async function getTodayQueues(hospitalId: string, departmentId?: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return prisma.queue.findMany({
    where: {
      hospitalId,
      ...(departmentId && { departmentId }),
      queueDate: { gte: today, lt: tomorrow },
    },
    include: {
      doctor: { include: { user: { select: { name: true } } } },
      department: { select: { name: true } },
      _count: {
        select: {
          tokens: { where: { status: { in: [TokenStatus.CONFIRMED, TokenStatus.ACTIVE] } } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

// ── GET QUEUE FOR PATIENT (public — no PII) ───────────────────────────────────

export async function getPublicQueueView(queueId: string) {
  const tokens = await prisma.token.findMany({
    where: {
      queueId,
      status: { in: [TokenStatus.CONFIRMED, TokenStatus.ACTIVE] },
    },
    orderBy: { tokenNo: "asc" },
    select: { tokenNo: true, status: true, tokenType: true },
  });
  return tokens;
}

// ── INVALIDATE CACHE ─────────────────────────────────────────────────────────

export async function invalidateQueueCache(queueId: string) {
  const redis = getRedis();
  await redis.del(RedisKeys.queueState(queueId));
  await redis.del(RedisKeys.queueEWT(queueId));
}
