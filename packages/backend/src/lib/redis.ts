import Redis from "ioredis";
import { env } from "../config/env";
import { logger } from "./logger";

let _redis: Redis | null = null;

function getRedisClient(): Redis {
  if (_redis) return _redis;
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    enableOfflineQueue: false,
  });
  client.on("error", (err: unknown) => {
    logger.warn({ err }, "Redis connection error — falling back to in-memory");
  });
  _redis = client;
  return client;
}

export const redis = getRedisClient();

export async function redisSet(key: string, value: string, ttlSeconds: number): Promise<boolean> {
  try {
    await redis.set(key, value, "EX", ttlSeconds);
    return true;
  } catch (err) {
    logger.warn({ err, key }, "Redis SET failed — falling back to in-memory");
    return false;
  }
}

export async function redisGet(key: string): Promise<string | null> {
  try {
    return await redis.get(key);
  } catch (err) {
    logger.warn({ err, key }, "Redis GET failed — falling back to in-memory");
    return null;
  }
}

export async function redisDel(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (err) {
    logger.warn({ err, key }, "Redis DEL failed");
  }
}
