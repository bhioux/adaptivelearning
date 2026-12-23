import { Queue } from "bullmq";
import { logger } from "./logger";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { scheduleWeeklyReport } from "../jobs/progressReports";
import { scheduleNewsIngest } from "../jobs/newsIngest";

const redisConnection = {
  url: env.REDIS_URL,
  maxRetriesPerRequest: 3,
  retryDelayOnDataAbort: 500,
  retryStrategy: undefined,
};

export type WorkerName = "reminders" | "progressReports" | "payouts" | "news";

export const workerNames: WorkerName[] = ["reminders", "progressReports", "payouts", "news"];

export const queues: Record<WorkerName, Queue> = {
  reminders: new Queue("reminders", { connection: redisConnection }),
  progressReports: new Queue("progressReports", { connection: redisConnection }),
  payouts: new Queue("payouts", { connection: redisConnection }),
  news: new Queue("news", { connection: redisConnection }),
};

export interface JobData {
  [key: string]: unknown;
}

export interface JobEnqueueOptions {
  delay?: number;
  maxAttempts?: number;
}

export function enqueue<K extends WorkerName>(
  queueName: K,
  jobName: string,
  data: JobData,
  opts: JobEnqueueOptions = {},
): void {
  const queue = queues[queueName];
  void queue
    .add(jobName, data, {
      attempts: opts.maxAttempts ?? 3,
      backoff: { type: "exponential", delay: opts.delay ?? 1000 },
    })
    .then(() => logger.info({ queue: queueName, job: jobName, data }, "job enqueued"))
    .catch((err) => logger.error({ err, queue: queueName, job: jobName }, "failed to enqueue job"));
}

export async function startQueues(): Promise<void> {
  for (const queue of Object.values(queues)) {
    await queue.waitUntilReady();
  }
}

export async function stopQueues(): Promise<void> {
  for (const queue of Object.values(queues)) {
    await queue.close();
  }
}

export async function closeAll(): Promise<void> {
  await Promise.all(workerNames.map((name) => queues[name].close()));
}

export async function startScheduler(): Promise<void> {
  try {
    const users = await prisma.users.findMany({ where: { email_verified: true } });
    for (const user of users) {
      await scheduleWeeklyReport(user.id);
    }
    logger.info({ count: users.length }, "scheduler: weekly reports scheduled");
  } catch (err) {
    logger.warn({ err }, "scheduler: failed to schedule weekly reports");
  }
  try {
    await scheduleNewsIngest();
  } catch (err) {
    logger.warn({ err }, "scheduler: failed to schedule news ingest");
  }
  try {
    await queues.payouts.add("payout-run", {}, {
      jobId: "payout-run-recurring",
      repeat: { pattern: "0 6 * * 1", tz: "UTC" },
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    });
    logger.info("scheduler: weekly payout run scheduled");
  } catch (err) {
    logger.warn({ err }, "scheduler: failed to schedule payout run");
  }
}
