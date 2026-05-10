import { getPublisher } from "../config/redis";
import { getQueueWithTokens, getPublicQueueView } from "../modules/queue/queue.service";
import { calculateBulkEWT } from "../modules/token/ewt.service";

// Broadcast queue update to all connected clients in that queue's room
export async function broadcastQueueUpdate(queueId: string): Promise<void> {
  try {
    const [queue, tokens, ewtMap] = await Promise.all([
      getQueueWithTokens(queueId),
      getPublicQueueView(queueId),
      calculateBulkEWT(queueId),
    ]);

    const payload = JSON.stringify({
      queueId,
      doctorId: queue.doctorId,
      hospitalId: queue.hospitalId,
      queueStatus: queue.status,
      tokens,
      ewtMap: Object.fromEntries(ewtMap),
      updatedAt: new Date().toISOString(),
    });

    const publisher = getPublisher();
    await publisher.publish("queue:update", payload);
  } catch (err) {
    console.error("[Socket] broadcastQueueUpdate failed:", (err as Error).message);
  }
}

// Broadcast to hospital room (receptionist dashboard)
export async function broadcastHospitalUpdate(hospitalId: string, event: string, data: unknown): Promise<void> {
  const payload = JSON.stringify({ hospitalId, event, data });
  const publisher = getPublisher();
  await publisher.publish("hospital:update", payload);
}
