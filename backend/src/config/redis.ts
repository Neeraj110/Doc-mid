import { Redis, type RedisOptions } from "ioredis";

let redisClient: Redis | null = null;
let hasLoggedRedisWarning = false;

/**
 * Resolves base Redis connection options from `REDIS_URL` (supporting `redis://`,
 * `rediss://`, and Upstash TLS endpoints) or individual `REDIS_*` variables.
 */
export function getBaseRedisOptions(): Pick<
  RedisOptions,
  "host" | "port" | "username" | "password" | "db" | "tls"
> {
  const rawUrl = process.env.REDIS_URL?.trim();
  const forceTls = process.env.REDIS_TLS === "true";

  if (rawUrl) {
    const parsed = new URL(rawUrl);
    const dbFromPath = parsed.pathname.replace(/^\//, "");
    const parsedDb = dbFromPath ? Number(dbFromPath) : Number(process.env.REDIS_DB || 0);
    const useTls =
      forceTls ||
      parsed.protocol === "rediss:" ||
      parsed.hostname.endsWith(".upstash.io");

    return {
      host: parsed.hostname || "127.0.0.1",
      port: Number(parsed.port || 6379),
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: Number.isFinite(parsedDb) ? parsedDb : 0,
      ...(useTls ? { tls: {} } : {}),
    };
  }

  const host = process.env.REDIS_HOST || "127.0.0.1";
  const useTls = forceTls || host.endsWith(".upstash.io");

  return {
    host,
    port: Number(process.env.REDIS_PORT || 6379),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0),
    ...(useTls ? { tls: {} } : {}),
  };
}

export function getRedisClient(): Redis {
  if (redisClient) {
    return redisClient;
  }

  redisClient = new Redis({
    ...getBaseRedisOptions(),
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
