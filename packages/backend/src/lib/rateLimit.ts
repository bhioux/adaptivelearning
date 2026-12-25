import type { Request, Response, NextFunction } from "express";
import { redis } from "./redis";
import { env } from "../config/env";
import { rateLimited } from "../errors/AppError";

interface Hit {
  at: number;
}

const HITS = new Map<string, Hit[]>();

export interface RateLimitOptions {
  max?: number;
  windowMs?: number;
}

export function rateLimit(options: RateLimitOptions = {}): (req: Request, res: Response, next: NextFunction) => void {
  const max = options.max ?? env.RATE_LIMIT_MAX;
  const windowMs = options.windowMs ?? env.RATE_LIMIT_WINDOW_MS;
  const ttlSeconds = Math.ceil(windowMs / 1000);

  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? "unknown";
    const route = `${req.method}:${req.path}`;
    const redisKey = `rl:${ip}:${route}`;

    try {
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.expire(redisKey, ttlSeconds);
      }
      if (count > max) {
        res.setHeader("Retry-After", String(ttlSeconds));
        return next(rateLimited("Too many requests. Retry shortly."));
      }
      return next();
    } catch {
      // Redis unavailable — fall back to in-memory sliding window
      const key = `${req.method} ${ip} ${req.path}`;
      const now = Date.now();
      const bucket = (HITS.get(key) ?? []).filter((h) => now - h.at < windowMs);
      if (bucket.length >= max) {
        const oldest = bucket[0]!;
        res.setHeader("Retry-After", String(Math.max(1, Math.ceil((windowMs - (now - oldest.at)) / 1000))));
        return next(rateLimited("Too many requests. Retry shortly."));
      }
      bucket.push({ at: now });
      HITS.set(key, bucket);
      if (HITS.size > 5000) {
        for (const [k, v] of HITS) {
          if (v.length === 0) HITS.delete(k);
        }
      }
      return next();
    }
  };
}

export default rateLimit;
