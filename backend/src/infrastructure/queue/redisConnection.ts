import type { ConnectionOptions } from "bullmq";
import { getRedisClient } from "../../config/redis.js";

export interface RedisHealthStatus {
  status: "up" | "down";
  latencyMs?: number;
  clientStatus?: string;
  error?: string;
}

/**
 * BullMQ requires `maxRetriesPerRequest: null` on queue and worker Redis connections.
 */
export function getBullMQRedisConnection(): ConnectionOptions {
  return {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT || 6379),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0),
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy: (times: number) => Math.min(times * 500, 5000),
  };
}

export async function checkRedisHealth(): Promise<RedisHealthStatus> {
  const client = getRedisClient();
  if (client.status !== "ready") {
    return {
      status: "down",
      clientStatus: client.status,
      error: `Redis client is ${client.status}`,
    };
  }

  const start = performance.now();
  try {
    await client.ping();
    return {
      status: "up",
      clientStatus: client.status,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (error) {
    return {
      status: "down",
      clientStatus: client.status,
      error: error instanceof Error ? error.message : "Unknown Redis error",
    };
  }
}
