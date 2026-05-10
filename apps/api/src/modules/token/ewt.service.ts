import { prisma } from "../../config/prisma";
import { TokenStatus } from "@prisma/client";
import { env } from "../../config/env";

// ── ADVANCED EWT ENGINE ───────────────────────────────────────────────────────
//
// Algorithm:
// 1. Get doctor's avg consultation time (historical weighted avg + doctor-set default)
// 2. Count confirmed/active tokens BEFORE the target token
// 3. Add total emergency delay minutes
// 4. Project actual clock time from doctor's start
// 5. For each break window: if projected time crosses it, add break duration
// 6. Return estimated absolute timestamp
//
// Historical weight: 70% recent history (last 50 tokens) + 30% doctor default
// If no history: use doctor's defaultAvgConsultMins 100%

interface BreakWindow { startTime: string; endTime: string; }

export interface EWTResult {
  tokensAhead: number;
  avgConsultMins: number;
  estimatedTimestamp: Date | null;
  estimatedMinutesFromNow: number;
  breakAdjustmentMins: number;
  emergencyDelayMins: number;
}

export async function calculateEWT(queueId: string, targetTokenNo: number): Promise<EWTResult> {
  const queue = await prisma.queue.findUnique({
    where: { id: queueId },
    include: {
      doctor: {
        include: {
          breaks: true,
          schedules: true,
        },
      },
      emergencyDelays: true,
    },
  });
  if (!queue) throw new Error("Queue not found");

  const { doctor, totalEmergencyDelayMins } = queue;

  // ─ 1. Avg consult time ─────────────────────────────────────────────────────
  const historyTokens = await prisma.token.findMany({
    where: {
      queue: { doctorId: doctor.id },
      status: TokenStatus.COMPLETED,
      calledAt: { not: null },
      completedAt: { not: null },
    },
    orderBy: { completedAt: "desc" },
    take: 50,
    select: { calledAt: true, completedAt: true },
  });

  let historicalAvg = 0;
  if (historyTokens.length > 0) {
    const durations = historyTokens.map(
      (t) => (t.completedAt!.getTime() - t.calledAt!.getTime()) / 60000
    );
    historicalAvg = durations.reduce((s, d) => s + d, 0) / durations.length;
  }

  const docDefault = doctor.defaultAvgConsultMins;
  const avgConsultMins = historyTokens.length >= 5
    ? historicalAvg * 0.7 + docDefault * 0.3  // weighted: 70% history, 30% doctor default
    : docDefault;                               // no history: use doctor default 100%

  // ─ 2. Tokens ahead ────────────────────────────────────────────────────────
  const tokensAhead = await prisma.token.count({
    where: {
      queueId,
      tokenNo: { lt: targetTokenNo },
      status: { in: [TokenStatus.CONFIRMED, TokenStatus.ACTIVE] },
    },
  });

  // ─ 3. Doctor's start time today ────────────────────────────────────────────
  const today = queue.queueDate;
  const dayOfWeek = today.getDay();
  const schedule = doctor.schedules.find((s) => s.dayOfWeek === dayOfWeek);

  let referenceTime = queue.openedAt ?? new Date(); // fallback to when queue opened
  if (schedule) {
    const [h, m] = schedule.startTime.split(":").map(Number);
    referenceTime = new Date(today);
    referenceTime.setHours(h, m, 0, 0);
  }

  // If doctor has already called tokens, use the LAST calledAt as reference
  const lastCalled = await prisma.token.findFirst({
    where: { queueId, calledAt: { not: null } },
    orderBy: { calledAt: "desc" },
    select: { calledAt: true },
  });
  if (lastCalled?.calledAt) {
    referenceTime = lastCalled.calledAt;
  }

  // ─ 4. Raw estimated time ──────────────────────────────────────────────────
  const rawMins = tokensAhead * avgConsultMins + totalEmergencyDelayMins;
  let estimatedMs = referenceTime.getTime() + rawMins * 60000;

  // ─ 5. Break adjustment ────────────────────────────────────────────────────
  let breakAdjustmentMins = 0;
  const breaks: BreakWindow[] = doctor.breaks;
  const queueDateStr = today.toISOString().split("T")[0];

  for (const b of breaks) {
    const [bsh, bsm] = b.startTime.split(":").map(Number);
    const [beh, bem] = b.endTime.split(":").map(Number);

    const breakStart = new Date(`${queueDateStr}T${b.startTime}:00`).getTime();
    const breakEnd = new Date(`${queueDateStr}T${b.endTime}:00`).getTime();
    const breakDuration = (breakEnd - breakStart) / 60000;

    // If estimated time falls inside break OR the next consultation would cross break start
    if (
      (estimatedMs > breakStart && estimatedMs < breakEnd) ||
      (estimatedMs <= breakStart && estimatedMs + avgConsultMins * 60000 > breakStart)
    ) {
      estimatedMs += breakDuration * 60000;
      breakAdjustmentMins += breakDuration;
    }
  }

  const estimatedTimestamp = new Date(estimatedMs);
  const estimatedMinutesFromNow = Math.max(0, (estimatedMs - Date.now()) / 60000);

  return {
    tokensAhead,
    avgConsultMins: Math.round(avgConsultMins * 10) / 10,
    estimatedTimestamp: queue.status === "CLOSED" || queue.status === "COMPLETED" ? null : estimatedTimestamp,
    estimatedMinutesFromNow: Math.round(estimatedMinutesFromNow),
    breakAdjustmentMins: Math.round(breakAdjustmentMins),
    emergencyDelayMins: totalEmergencyDelayMins,
  };
}

// ── BULK EWT FOR ALL TOKENS IN QUEUE ─────────────────────────────────────────

export async function calculateBulkEWT(queueId: string): Promise<Map<number, EWTResult>> {
  const tokens = await prisma.token.findMany({
    where: {
      queueId,
      status: { in: [TokenStatus.CONFIRMED, TokenStatus.ACTIVE] },
    },
    orderBy: { tokenNo: "asc" },
    select: { tokenNo: true },
  });

  const results = new Map<number, EWTResult>();
  for (const token of tokens) {
    const ewt = await calculateEWT(queueId, token.tokenNo);
    results.set(token.tokenNo, ewt);
  }
  return results;
}

// ── SHOULD NOTIFY CHECK ───────────────────────────────────────────────────────

export function shouldNotifyEWTChange(
  oldMins: number,
  newMins: number,
  tokensAhead: number
): boolean {
  const threshold = env.EWT_NOTIFY_THRESHOLD_MINUTES;
  const diff = Math.abs(newMins - oldMins);
  // Only notify patients who are close enough that 15 min matters
  const isCloseEnough = tokensAhead <= 10;
  return diff >= threshold && isCloseEnough;
}
