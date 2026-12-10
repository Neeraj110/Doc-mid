import type { NextFunction, Request, Response } from "express";
import { getRedisClient } from "../config/redis.js";
import { ApiError } from "../utils/apiError.js";

export interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
}

interface MemoryEntry {
  count: number;
  resetAt: number;
}

const REDIS_FIXED_WINDOW_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return { current, ttl }
`;

function defaultKeyGenerator(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

/**
 * Creates a fixed-window rate limiter middleware backed by Redis,
 * automatically falling back to an in-memory store if Redis is unavailable.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const {
    keyPrefix,
    windowMs,
    maxRequests,
    message = "Too many requests, please try again later.",
    keyGenerator = defaultKeyGenerator,
  } = options;

  const memoryStore = new Map<string, MemoryEntry>();
  let lastPruneAt = Date.now();

  function consumeMemory(key: string): { count: number; ttlMs: number } {
    const now = Date.now();

    if (now - lastPruneAt > windowMs) {
      for (const [entryKey, entry] of memoryStore.entries()) {
        if (entry.resetAt <= now) {
          memoryStore.delete(entryKey);
        }
      }
      lastPruneAt = now;
    }

    const existing = memoryStore.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowMs;
      memoryStore.set(key, { count: 1, resetAt });
      return { count: 1, ttlMs: windowMs };
    }

    existing.count += 1;
    return { count: existing.count, ttlMs: Math.max(1, existing.resetAt - now) };
  }

  async function consumeRedis(
    key: string
  ): Promise<{ count: number; ttlMs: number } | null> {
    const redis = getRedisClient();
    if (redis.status !== "ready") {
      return null;
    }

    try {
      const result = (await redis.eval(
        REDIS_FIXED_WINDOW_LUA,
        1,
        key,
        String(windowMs)
      )) as [number, number];

      const count = Number(result[0]);
      const ttlMs = result[1] > 0 ? Number(result[1]) : windowMs;
      return { count, ttlMs };
    } catch {
      return null;
    }
  }

  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const identifier = keyGenerator(req);
    const redisKey = `ratelimit:${keyPrefix}:${identifier}`;

    const hit = (await consumeRedis(redisKey)) ?? consumeMemory(redisKey);
    const remaining = Math.max(0, maxRequests - hit.count);
    const resetSeconds = Math.ceil(hit.ttlMs / 1000);

    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (hit.count > maxRequests) {
      res.setHeader("Retry-After", String(resetSeconds));
      return next(ApiError.tooManyRequests(message));
    }

    next();
  };
}
