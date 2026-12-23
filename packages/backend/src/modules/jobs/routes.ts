import { Router, type Request, type Response, type NextFunction } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env";
import { logger } from "../../lib/logger";
import { prisma } from "../../db/prisma";
import { scheduleWeeklyReport } from "../../jobs/progressReports";
import { scheduleReminder } from "../../jobs/reminders";

export const jobsRouter: Router = Router();

const actionSchema = z.object({
  action: z.enum(["run-reminders", "run-progress-reports"]),
});

function verifyHmac(secret: string, body: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  if (expectedBuf.length !== sigBuf.length) return false;
  return timingSafeEqual(expectedBuf, sigBuf);
}

jobsRouter.post(
  "/jobs/cron-webhook",
  express_rawBody,
  async (req: Request & { rawBody?: string }, res: Response, next: NextFunction) => {
    try {
      const signature = req.headers["x-cron-signature"];
      if (typeof signature !== "string" || !signature) {
        return res.status(401).json({ error: "Missing X-Cron-Signature header" });
      }
      const rawBody = req.rawBody ?? JSON.stringify(req.body);
      if (!verifyHmac(env.CRON_WEBHOOK_SECRET, rawBody, signature)) {
        logger.warn("cron-webhook: invalid HMAC signature");
        return res.status(401).json({ error: "Invalid signature" });
      }

      const parsed = actionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid action" });
      }

      const { action } = parsed.data;

      if (action === "run-reminders") {
        const lookahead = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const sessions = await prisma.live_sessions.findMany({
          where: { started_at: { gte: new Date(), lte: lookahead }, ended_at: null },
          include: { attendance: { select: { user_id: true } } },
        });
        let enqueued = 0;
        for (const session of sessions) {
          for (const att of session.attendance) {
            const sendAt = new Date(session.started_at.getTime() - 30 * 60 * 1000);
            await scheduleReminder(att.user_id, session.id, sendAt);
            enqueued++;
          }
        }
        logger.info({ enqueued }, "cron-webhook: reminders sweep done");
        return res.json({ ok: true, enqueued });
      }

      if (action === "run-progress-reports") {
        const users = await prisma.users.findMany({ where: { email_verified: true } });
        for (const user of users) {
          await scheduleWeeklyReport(user.id);
        }
        logger.info({ count: users.length }, "cron-webhook: progress reports scheduled");
        return res.json({ ok: true, scheduled: users.length });
      }

      return res.status(400).json({ error: "Unknown action" });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * Middleware to capture raw request body for HMAC verification.
 * Must be applied before express.json() parses the body.
 * Since express.json() runs at the app level we re-serialize the body here.
 */
function express_rawBody(
  req: Request & { rawBody?: string },
  _res: Response,
  next: NextFunction,
): void {
  // If body was already parsed by express.json(), serialize it back.
  if (req.rawBody === undefined && req.body !== undefined) {
    req.rawBody = JSON.stringify(req.body);
  }
  next();
}
