import type { ConnectionOptions } from "bullmq";
import { getBaseRedisOptions, getRedisClient } from "../../config/redis.js";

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
    ...getBaseRedisOptions(),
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
