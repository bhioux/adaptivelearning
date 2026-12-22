import { prisma } from "../db/prisma";
import { logger } from "./logger";

/** Create an in-app notification. Best-effort: never throws into the caller. */
export async function notify(
  userId: string,
  input: { title: string; body?: string; channel?: string },
): Promise<void> {
  try {
    await prisma.notifications.create({
      data: {
        user_id: userId,
        channel: input.channel ?? "in_app",
        title: input.title,
        body: input.body ?? "",
      },
    });
  } catch (err) {
    logger.warn({ err, userId }, "notification write failed");
  }
}