import { Redis } from "ioredis";

let redisClient: Redis | null = null;
let hasLoggedRedisWarning = false;

export function getRedisClient(): Redis {
  if (redisClient) {
    return redisClient;
  }

  redisClient = new Redis({
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT || 6379),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0),
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  });

  redisClient.on("ready", () => {
    hasLoggedRedisWarning = false;
    console.info("[Redis] Connected and ready");
  });

  redisClient.on("error", (err) => {
    if (!hasLoggedRedisWarning) {
      hasLoggedRedisWarning = true;
      console.warn(
        `[Redis] Unavailable (${err.message}). Using in-memory fallback where supported.`
      );
    }
  });

  // Trigger initial non-blocking connect
  redisClient.connect().catch(() => {
    // Handled by error listener; callers check client.status === "ready"
  });

  return redisClient;
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient && redisClient.status !== "end") {
    await redisClient.quit().catch(() => {
      redisClient?.disconnect();
    });
    redisClient = null;
  }
}
