import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest, forbidden, notFound } from "../../errors/AppError";
import { emitXapi } from "../../lib/xapi";
import type { Assessment, CourseExport, GradeExportResponse, Item, Lesson, ScormExportResponse } from "@al/shared";

export const interopRouter: Router = Router();
interopRouter.use(sessionAuth);

/**
 * Export access rule shared by the grades and SCORM projections: ADMIN may
 * export anyone, STUDENT only themselves, and TUTOR only students enrolled in
 * a class whose arm is assigned to that tutor (class_enrollments → classes →
 * class_arms.assigned_tutor_id).
 */
async function assertExportAccess(req: AuthedRequest, studentId: string): Promise<void> {
  if (req.user!.role === "STUDENT" && studentId !== req.user!.id) {
    throw forbidden("You can only export your own grades");
  }
  if (req.user!.role === "TUTOR") {
    const enrollment = await prisma.class_enrollments.findFirst({
      where: {
        user_id: studentId,
        class: { class_arms: { some: { assigned_tutor_id: req.user!.id } } },
      },
    });
    if (!enrollment) {
      throw forbidden("You can only export students enrolled in your classes");
    }
  }
}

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

// ---------------------------------------------------------------------------
// Grade passback / content exports (Phase 7)
// ---------------------------------------------------------------------------

interopRouter.get("/export/grades/:studentId", requireRoles("TUTOR", "ADMIN", "STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    await assertExportAccess(req, req.params.studentId);
    const submissions = await prisma.submissions.findMany({
      where: { student_id: req.params.studentId },
      include: { student: { select: { email: true } } },
    });
    const body: GradeExportResponse = {
      statements: submissions.map((s) => ({
        actor: s.student.email,
        verb: "scored",
        object: `/lessons/${s.lesson_id}`,
        result: {
          score: s.score,
          submittedAt: s.submitted_at ? s.submitted_at.toISOString() : null,
        },
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

interopRouter.get("/export/scorm/:studentId", requireRoles("TUTOR", "ADMIN", "STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    await assertExportAccess(req, req.params.studentId);
    const submissions = await prisma.submissions.findMany({
      where: { student_id: req.params.studentId },
    });
    const progress = await prisma.lesson_progress.findMany({
      where: { user_id: req.params.studentId },
    });
    const completed = new Set(progress.map((p) => p.lesson_id));
    const body: ScormExportResponse = {
      records: submissions.map((s) => ({
        studentId: req.params.studentId,
        lessonId: s.lesson_id,
        score: s.score,
        completion: completed.has(s.lesson_id) ? ("completed" as const) : ("incomplete" as const),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

const exportItemOut = (i: { id: string; assessment_id: string; question: unknown; options: unknown; correct_answer: unknown; points: number; difficulty: number; explanation: string | null }) => ({
  id: i.id,
  assessmentId: i.assessment_id,
  question: i.question as Item["question"],
  options: i.options as Item["options"],
  correctAnswer: i.correct_answer as Item["correctAnswer"],
  points: i.points,
  difficulty: i.difficulty,
  explanation: i.explanation,
});

const exportAssessmentOut = (a: { id: string; lesson_id: string; type: string; config: unknown; max_score: number | null; created_at: Date; updated_at: Date; items: Array<Parameters<typeof exportItemOut>[0]> }) => ({
  id: a.id,
  lessonId: a.lesson_id,
  type: a.type,
  config: a.config as Assessment["config"],
  maxScore: a.max_score,
  createdAt: a.created_at.toISOString(),
  updatedAt: a.updated_at.toISOString(),
  items: a.items.map(exportItemOut),
});

const exportLessonOut = (l: { id: string; module_id: string; title: string; order: number; content: unknown; duration_seconds: number | null; created_at: Date; updated_at: Date; assessments: Array<Parameters<typeof exportAssessmentOut>[0]> }) => ({
  id: l.id,
  moduleId: l.module_id,
  title: l.title,
  order: l.order,
  content: l.content as Lesson["content"],
  durationSeconds: l.duration_seconds,
  createdAt: l.created_at.toISOString(),
  updatedAt: l.updated_at.toISOString(),
  assessments: l.assessments.map(exportAssessmentOut),
});

const exportModuleOut = (m: { id: string; course_id: string; title: string; order: number; content_url: string | null; video_url: string | null; created_at: Date; updated_at: Date; lessons: Array<Parameters<typeof exportLessonOut>[0]> }) => ({
  id: m.id,
  courseId: m.course_id,
  title: m.title,
  order: m.order,
  contentUrl: m.content_url,
  videoUrl: m.video_url,
  createdAt: m.created_at.toISOString(),
  updatedAt: m.updated_at.toISOString(),
  lessons: m.lessons.map(exportLessonOut),
});

interopRouter.get("/export/courses/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const course = await prisma.courses.findUnique({
      where: { id: req.params.id },
      include: {
        modules: {
          orderBy: { order: "asc" },
          include: {
            lessons: {
              orderBy: { order: "asc" },
              include: { assessments: { include: { items: true } } },
            },
          },
        },
      },
    });
    if (!course) throw notFound("Course not found");
    const body: CourseExport = {
      id: course.id,
      title: course.title,
      slug: course.slug,
      description: course.description,
      level: course.level,
      parentCourseId: course.parent_course_id,
      isPublished: course.is_published,
      createdAt: course.created_at.toISOString(),
      updatedAt: course.updated_at.toISOString(),
      modules: course.modules.map(exportModuleOut),
    };
    res.json(body);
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