import { Redis } from "ioredis";
import { env } from "./env";

let redis: Redis;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
    });

    redis.on("connect", () => console.log("✅  Redis connected"));
    redis.on("error", (err) => console.error("❌  Redis error:", err.message));
    redis.on("reconnecting", () => console.log("🔄  Redis reconnecting..."));
  }
  return redis;
}

// Pub/Sub clients (separate connections required for subscribe)
let publisher: Redis;
let subscriber: Redis;

export function getPublisher(): Redis {
  if (!publisher) {
    publisher = new Redis(env.REDIS_URL, { lazyConnect: true });
  }
  return publisher;
}

export function getSubscriber(): Redis {
  if (!subscriber) {
    subscriber = new Redis(env.REDIS_URL, { lazyConnect: true });
  }
  return subscriber;
}

// Cache helpers
export const RedisKeys = {
  queueState: (queueId: string) => `queue:${queueId}:state`,
  queueEWT: (queueId: string) => `queue:${queueId}:ewt`,
  tokenStatus: (tokenId: string) => `token:${tokenId}:status`,
  patientSession: (userId: string) => `session:${userId}`,
  rateLimit: (ip: string) => `rl:${ip}`,
};

export const CACHE_TTL = {
  queueState: 60,       // 1 minute
  ewt: 30,              // 30 seconds
  tokenStatus: 120,     // 2 minutes
  session: 60 * 60 * 24, // 24 hours
};

export async function connectRedis() {
  const r = getRedis();
  await r.connect();
}
