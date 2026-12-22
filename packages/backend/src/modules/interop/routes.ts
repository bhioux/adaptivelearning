import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest } from "../../errors/AppError";
import { emitXapi } from "../../lib/xapi";

export const interopRouter: Router = Router();
interopRouter.use(sessionAuth);

/**
 * Interoperability wrappers (Phase 5):
 *   - xAPI statement emission + retrieval (scorm_xapi_records)
 *   - SCORM 2004 record ingestion (same store)
 *   - LTI v1.3 launch (stub until a tool platform is configured)
 */

const statementSchema = z.object({
  verb: z.string().min(1, "verb is required"),
  object: z.string().min(1, "object is required"),
  statement: z.record(z.string(), z.unknown()).optional(),
});

interopRouter.post("/xapi/statements", requireRoles("STUDENT", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = statementSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    await emitXapi(req.user!.id, parsed.data.verb, parsed.data.object, (parsed.data.statement ?? {}) as never);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

interopRouter.get("/xapi/statements", requireRoles("ADMIN", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.role === "ADMIN" ? req.query.userId : req.user!.id;
    const where = typeof userId === "string" && userId ? { user_id: userId } : {};
    const records = await prisma.scorm_xapi_records.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: 100,
    });
    res.json({
      statements: records.map((r) => ({
        id: r.id,
        userId: r.user_id,
        actor: r.actor,
        verb: r.verb,
        object: r.object,
        statement: r.statement,
        timestamp: r.timestamp.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

interopRouter.post("/scorm/records", requireRoles("STUDENT", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = statementSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const record = await prisma.scorm_xapi_records.create({
      data: {
        user_id: req.user!.id,
        actor: req.user!.id,
        verb: parsed.data.verb,
        object: parsed.data.object,
        statement: (parsed.data.statement ?? {}) as never,
      },
    });
    res.status(201).json({ id: record.id, verb: record.verb, object: record.object });
  } catch (err) {
    next(err);
  }
});

interopRouter.get("/lti/launch", requireRoles("STUDENT", "TUTOR", "ADMIN"), async (_req: AuthedRequest, res: Response) => {
  res.json({
    ltiVersion: "1.3",
    configured: false,
    note: "LTI v1.3 tool platform not configured (Phase 5).",
  });
});

export { prisma };