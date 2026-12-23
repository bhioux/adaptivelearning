import { Queue, Worker, type Job } from "bullmq";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../db/prisma";
import { sendProgressReportEmail } from "../lib/email";

const redisConnection = { url: env.REDIS_URL, maxRetriesPerRequest: 1 };

const progressReportsQueue = new Queue("progressReports", { connection: redisConnection });

export interface ProgressReportJobPayload {
  userId: string;
}

/**
 * BullMQ processor function — handles individual `send-progress-report` jobs.
 */
export async function runProgressReportsJob(job: Job): Promise<void> {
  const payload = job.data as ProgressReportJobPayload;
  const { userId } = payload;

  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { email: true, display_name: true },
  });
  if (!user) {
    logger.warn({ userId }, "progress-reports job: user not found, skipping");
    return;
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const submissions = await prisma.submissions.findMany({
    where: {
      student_id: userId,
      created_at: { gte: sevenDaysAgo },
    },
    select: { score: true, lesson_id: true },
  });

  const count = submissions.length;
  const scores = submissions.map((s) => s.score ?? 0);
  const avgScore = count > 0 ? scores.reduce((a, b) => a + b, 0) / count : 0;
  const lessonsAttempted = new Set(submissions.map((s) => s.lesson_id)).size;

  const reportHtml = buildReportHtml({ count, avgScore, lessonsAttempted });
  const name = user.display_name ?? user.email;

  await sendProgressReportEmail(user.email, { name, reportHtml });
  logger.info({ userId, count, avgScore, lessonsAttempted }, "progress report email sent");
}

function buildReportHtml(stats: {
  count: number;
  avgScore: number;
  lessonsAttempted: number;
}): string {
  const { count, avgScore, lessonsAttempted } = stats;
  return `
    <table style="border-collapse:collapse;width:100%;max-width:500px">
      <thead>
        <tr>
          <th style="text-align:left;padding:8px;border-bottom:1px solid #e2e8f0">Metric</th>
          <th style="text-align:right;padding:8px;border-bottom:1px solid #e2e8f0">Last 7 days</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding:8px">Submissions</td>
          <td style="padding:8px;text-align:right">${count}</td>
        </tr>
        <tr>
          <td style="padding:8px">Average score</td>
          <td style="padding:8px;text-align:right">${avgScore.toFixed(1)}</td>
        </tr>
        <tr>
          <td style="padding:8px">Lessons attempted</td>
          <td style="padding:8px;text-align:right">${lessonsAttempted}</td>
        </tr>
      </tbody>
    </table>
  `;
}

/**
 * Enqueue (or upsert) a repeatable weekly progress report job for a user.
 */
export async function scheduleWeeklyReport(userId: string): Promise<void> {
  await progressReportsQueue.add(
    "send-progress-report",
    { userId } satisfies ProgressReportJobPayload,
    {
      jobId: `weekly-report-${userId}`,
      repeat: { pattern: "0 8 * * 0" },
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    },
  );
  logger.info({ userId }, "weekly progress report job scheduled");
}

/**
 * Start a Worker that processes `send-progress-report` jobs.
 */
export function startProgressReportsWorker(): Worker {
  return new Worker("progressReports", runProgressReportsJob, { connection: redisConnection });
}
