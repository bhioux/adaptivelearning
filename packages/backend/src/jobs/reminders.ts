import { Queue, Worker, type Job } from "bullmq";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../db/prisma";
import { sendReminderEmail } from "../lib/email";

const redisConnection = { url: env.REDIS_URL, maxRetriesPerRequest: 1 };

const remindersQueue = new Queue("reminders", { connection: redisConnection });

export interface ReminderJobPayload {
  userId: string;
  sessionId: string;
}

/**
 * BullMQ processor function — handles individual `send-reminder` jobs.
 */
export async function runRemindersJob(job: Job): Promise<void> {
  const payload = job.data as ReminderJobPayload;
  const { userId, sessionId } = payload;

  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { email: true, display_name: true },
  });
  if (!user) {
    logger.warn({ userId }, "reminders job: user not found, skipping");
    return;
  }

  const session = await prisma.live_sessions.findUnique({
    where: { id: sessionId },
    include: { class_arm: true },
  });
  if (!session) {
    logger.warn({ sessionId }, "reminders job: live session not found, skipping");
    return;
  }

  const sessionTitle = session.class_arm.arm_name;
  const sessionTime = session.started_at.toUTCString();
  const name = user.display_name ?? user.email;

  await sendReminderEmail(user.email, { name, sessionTitle, sessionTime });
  logger.info({ userId, sessionId }, "reminder email sent");
}

/**
 * Enqueue a delayed reminder job for a specific user and live session.
 */
export async function scheduleReminder(
  userId: string,
  sessionId: string,
  sendAt: Date,
): Promise<void> {
  const delay = Math.max(0, sendAt.getTime() - Date.now());
  await remindersQueue.add(
    "send-reminder",
    { userId, sessionId } satisfies ReminderJobPayload,
    {
      delay,
      jobId: `reminder-${userId}-${sessionId}`,
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    },
  );
  logger.info({ userId, sessionId, delay }, "reminder job scheduled");
}

/**
 * Start a Worker that processes `send-reminder` jobs.
 * Called from jobs/index.ts via startWorkers().
 */
export function startRemindersWorker(): Worker {
  return new Worker("reminders", runRemindersJob, { connection: redisConnection });
}
