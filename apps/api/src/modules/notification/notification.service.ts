import twilio from "twilio";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { NotificationType, Prisma } from "@prisma/client";

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);

// ── CORE SMS SENDER ───────────────────────────────────────────────────────────

export async function sendSMS(to: string, body: string): Promise<boolean> {
  try {
    await twilioClient.messages.create({
      body,
      from: env.TWILIO_PHONE,
      to: to.startsWith("+") ? to : `+91${to}`, // Default India if no country code
    });
    return true;
  } catch (err) {
    console.error("SMS failed:", (err as Error).message);
    return false;
  }
}

// ── NOTIFICATION HELPERS ──────────────────────────────────────────────────────

interface NotifyParams {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  phone?: string;
  data?: Record<string, unknown>;
  hospitalId?: string;
}

export async function notify(params: NotifyParams): Promise<void> {
  const { userId, type, title, body, phone, data, hospitalId } = params;

  // Save to DB (in-app notification)
  await prisma.notification.create({
    data: { userId, type, title, body, data: (data ?? Prisma.JsonNull) as Prisma.InputJsonValue, hospitalId, channel: "sms" },
  });

  // Send SMS if phone available
  if (phone) {
    const sent = await sendSMS(phone, `${title}: ${body}`);
    if (sent) {
      await prisma.notification.updateMany({
        where: { userId, type, body },
        data: { sentAt: new Date() },
      });
    }
  }
}

// ── TEMPLATE NOTIFICATIONS ────────────────────────────────────────────────────

export async function notifyTokenConfirmed(params: {
  userId: string; phone?: string; tokenNo: number; doctorName: string;
  estimatedTime: string; hospitalId: string; accessCode: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.TOKEN_CONFIRMED,
    title: "ZeroWait Token Confirmed",
    body: `Token #${params.tokenNo} confirmed. Doctor: ${params.doctorName}. Est. time: ${params.estimatedTime}. Access Code: ${params.accessCode}`,
    phone: params.phone,
    data: { tokenNo: params.tokenNo, accessCode: params.accessCode },
  });
}

export async function notifyPaymentReminder(params: {
  userId: string; phone?: string; amount: number; deadlineHrs: number;
  hospitalId: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.PAYMENT_REMINDER,
    title: "ZeroWait Payment Due",
    body: `Please pay ₹${params.amount} within ${params.deadlineHrs} hours to confirm your token. Unpaid tokens are automatically released.`,
    phone: params.phone,
  });
}

export async function notifyQueueDelay(params: {
  userId: string; phone?: string; delayMins: number; newEstimatedTime: string; hospitalId: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.QUEUE_DELAY,
    title: "ZeroWait Queue Update",
    body: `Your estimated consultation time has shifted by ~${params.delayMins} minutes. Updated time: ${params.newEstimatedTime}.`,
    phone: params.phone,
  });
}

export async function notifyLeaveNow(params: {
  userId: string; phone?: string; minutesToLeave: number; hospitalName: string; hospitalId: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.LEAVE_NOW,
    title: "Time to Leave — ZeroWait",
    body: `Please leave within the next ${params.minutesToLeave} minutes to arrive at ${params.hospitalName} on time for your consultation.`,
    phone: params.phone,
  });
}

export async function notifySwapRequest(params: {
  userId: string; phone?: string; requesterTokenNo: number;
  theirEstimatedTime: string; yourEstimatedTime: string; reason: string; hospitalId: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.SWAP_REQUEST,
    title: "ZeroWait Token Swap Request",
    body: `Token #${params.requesterTokenNo} wants to swap with you. Their slot: ${params.theirEstimatedTime}. Your slot: ${params.yourEstimatedTime}. Reason: ${params.reason}. Open the app to accept or reject.`,
    phone: params.phone,
  });
}

export async function notifyPrescriptionReady(params: {
  userId: string; phone?: string; doctorName: string; hospitalId: string;
}) {
  await notify({
    userId: params.userId,
    hospitalId: params.hospitalId,
    type: NotificationType.PRESCRIPTION_READY,
    title: "Prescription Ready — ZeroWait",
    body: `Your prescription from Dr. ${params.doctorName} is ready. View it in the ZeroWait app.`,
    phone: params.phone,
  });
}
