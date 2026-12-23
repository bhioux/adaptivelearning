import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest, notFound } from "../../errors/AppError";
import { emitXapi } from "../../lib/xapi";

export const proctoringRouter: Router = Router();
proctoringRouter.use(sessionAuth);

/**
 * Proctoring (Phase 4). The Python sidecar (gaze/audio ML) plugs in behind this
 * API; the Node service owns sessions, incidents, and the integrity score so the
 * review workflow works without the sidecar.
 */

const PENALTY: Record<string, number> = {
  tab_switch: 5,
  blur: 3,
  audio: 10,
  face_lost: 7,
  fullscreen_exit: 4,
};

const sessionOut = (s: {
  id: string;
  user_id: string;
  lesson_id: string | null;
  status: string;
  integrity_score: number;
  started_at: Date;
  ended_at: Date | null;
}) => ({
  id: s.id,
  userId: s.user_id,
  lessonId: s.lesson_id,
  status: s.status,
  integrityScore: s.integrity_score,
  startedAt: s.started_at.toISOString(),
  endedAt: s.ended_at ? s.ended_at.toISOString() : null,
});

proctoringRouter.post("/proctoring/sessions", requireRoles("STUDENT", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ lessonId: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const session = await prisma.proctoring_sessions.create({
      data: { user_id: req.user!.id, lesson_id: parsed.data.lessonId ?? null },
    });
    await emitXapi(req.user!.id, "started", `/proctoring/${session.id}`, { sessionId: session.id });
    res.status(201).json(sessionOut(session));
  } catch (err) {
    next(err);
  }
});

const incidentSchema = z.object({
  type: z.string().min(1, "type is required"),
  severity: z.number().min(0).max(5).optional(),
});

proctoringRouter.post("/proctoring/sessions/:id/incident", requireRoles("STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = incidentSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const session = await prisma.proctoring_sessions.findUnique({ where: { id: req.params.id } });
    if (!session) throw notFound("Session not found");
    if (session.user_id !== req.user!.id) throw notFound("Session not found");
    if (session.status !== "ACTIVE") throw badRequest("Session is not active");

    const severity = parsed.data.severity ?? 1;
    const penalty = (PENALTY[parsed.data.type] ?? 5) * severity;
    const updated = await prisma.$transaction(async (tx) => {
      await tx.proctoring_incidents.create({
        data: { session_id: session.id, type: parsed.data.type, severity },
      });
      return tx.proctoring_sessions.update({
        where: { id: session.id },
        data: { integrity_score: Math.max(0, session.integrity_score - penalty) },
      });
    });
    await emitXapi(req.user!.id, "flagged", `/proctoring/${session.id}`, {
      sessionId: session.id,
      type: parsed.data.type,
      severity,
    });
    res.status(201).json(sessionOut(updated));
  } catch (err) {
    next(err);
  }
});

proctoringRouter.post("/proctoring/sessions/:id/end", requireRoles("STUDENT", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const session = await prisma.proctoring_sessions.findUnique({ where: { id: req.params.id } });
    if (!session) throw notFound("Session not found");
    if (session.user_id !== req.user!.id) throw notFound("Session not found");
    const ended = await prisma.proctoring_sessions.update({
      where: { id: session.id },
      data: { status: "ENDED", ended_at: new Date() },
    });
    res.json(sessionOut(ended));
  } catch (err) {
    next(err);
  }
});

proctoringRouter.get("/proctoring/sessions", requireRoles("TUTOR", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Number(req.query.offset) || 0;

    const sessionMapper = (s: {
      id: string;
      lesson_id: string | null;
      integrity_score: number;
      started_at: Date;
      _count: { incidents: number };
    }) => ({
      id: s.id,
      lessonId: s.lesson_id,
      integrityScore: s.integrity_score,
      incidentCount: s._count.incidents,
      createdAt: s.started_at.toISOString(),
    });

    if (req.user!.role === "ADMIN") {
      const [sessions, total] = await prisma.$transaction([
        prisma.proctoring_sessions.findMany({
          skip: offset,
          take: limit,
          orderBy: { started_at: "desc" },
          include: { _count: { select: { incidents: true } } },
        }),
        prisma.proctoring_sessions.count(),
      ]);
      return res.json({ sessions: sessions.map(sessionMapper), total, limit, offset });
    }

    // TUTOR: scope to students enrolled in the tutor's assigned arms only
    const arms = await prisma.class_arms.findMany({
      where: { assigned_tutor_id: req.user!.id },
      select: { id: true },
    });
    const armIds = arms.map((a) => a.id);

    if (armIds.length === 0) {
      return res.json({ sessions: [], total: 0, limit, offset });
    }

    // class_enrollments has class_id — scope to classes belonging to those arms
    const armDetails = await prisma.class_arms.findMany({
      where: { id: { in: armIds } },
      select: { class_id: true },
    });
    const classIds = armDetails.map((a) => a.class_id);

    const enrollments = await prisma.class_enrollments.findMany({
      where: { class_id: { in: classIds } },
      select: { user_id: true },
    });
    const studentIds = [...new Set(enrollments.map((e) => e.user_id))];

    if (studentIds.length === 0) {
      return res.json({ sessions: [], total: 0, limit, offset });
    }

    const [sessions, total] = await prisma.$transaction([
      prisma.proctoring_sessions.findMany({
        where: { user_id: { in: studentIds } },
        skip: offset,
        take: limit,
        orderBy: { started_at: "desc" },
        include: { _count: { select: { incidents: true } } },
      }),
      prisma.proctoring_sessions.count({ where: { user_id: { in: studentIds } } }),
    ]);

    res.json({ sessions: sessions.map(sessionMapper), total, limit, offset });
  } catch (err) {
    next(err);
  }
});

proctoringRouter.get("/proctoring/scores/:sessionId", requireRoles("TUTOR", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const session = await prisma.proctoring_sessions.findUnique({
      where: { id: req.params.sessionId },
      include: { incidents: { orderBy: { created_at: "asc" } } },
    });
    if (!session) throw notFound("Session not found");
    res.json({
      ...sessionOut(session),
      incidents: session.incidents.map((i) => ({
        id: i.id,
        type: i.type,
        severity: i.severity,
        createdAt: i.created_at.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export { prisma };