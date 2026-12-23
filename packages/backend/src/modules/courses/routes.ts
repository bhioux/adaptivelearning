import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { badRequest, forbidden, notFound } from "../../errors/AppError";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { signPlaybackUrl } from "../../lib/video";
import { emitXapi } from "../../lib/xapi";
import { notify } from "../../lib/notify";
import { env } from "../../config/env";
import type { SubmissionGradeResponse } from "@al/shared";

export const coursesRouter: Router = Router();
coursesRouter.use(sessionAuth);

const courseOut = (c: { id: string; title: string; slug: string; description: string; level: string; is_published: boolean; created_at: Date; updated_at: Date }) => ({
  id: c.id,
  title: c.title,
  slug: c.slug,
  description: c.description,
  level: c.level,
  isPublished: c.is_published,
  createdAt: c.created_at.toISOString(),
  updatedAt: c.updated_at.toISOString(),
});

const lessonOut = (l: { id: string; module_id: string; title: string; order: number; content: unknown; duration_seconds: number | null; created_at: Date; updated_at: Date }) => ({
  id: l.id,
  moduleId: l.module_id,
  title: l.title,
  order: l.order,
  content: l.content,
  durationSeconds: l.duration_seconds,
  createdAt: l.created_at.toISOString(),
  updatedAt: l.updated_at.toISOString(),
});

const moduleOut = (m: { id: string; course_id: string; title: string; order: number; content_url: string | null; video_url: string | null; created_at: Date; updated_at: Date }) => ({
  id: m.id,
  courseId: m.course_id,
  title: m.title,
  order: m.order,
  contentUrl: m.content_url,
  videoUrl: m.video_url,
  createdAt: m.created_at.toISOString(),
  updatedAt: m.updated_at.toISOString(),
});

const assessmentOut = (a: { id: string; lesson_id: string; type: string; config: unknown; max_score: number | null; created_at: Date; updated_at: Date }) => ({
  id: a.id,
  lessonId: a.lesson_id,
  type: a.type,
  config: a.config,
  maxScore: a.max_score,
  createdAt: a.created_at.toISOString(),
  updatedAt: a.updated_at.toISOString(),
});

// --- Routes ---

coursesRouter.get("/courses", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const where = req.user?.role === "ADMIN" || req.user?.role === "TUTOR" ? {} : { is_published: true };
    const courses = await prisma.courses.findMany({ where: where as never, include: { modules: true }, orderBy: { created_at: "desc" } });
    res.json({ courses: courses.map((c) => ({ ...courseOut(c), modules: c.modules.map(moduleOut) })) });
  } catch (err) {
    next(err);
  }
});

coursesRouter.post("/courses", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      title: z.string().trim().min(1).max(200),
      slug: z.string().trim().min(1).max(100),
      description: z.string().trim().max(2000).optional(),
      level: z.string().trim().max(100).optional(),
      parentCourseId: z.string().optional(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const course = await prisma.courses.create({
      data: { title: parsed.data.title, slug: parsed.data.slug, description: parsed.data.description ?? "", level: parsed.data.level ?? "", parent_course_id: parsed.data.parentCourseId ?? null, is_published: false },
    });
    res.status(201).json(courseOut(course));
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/courses/:id", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const course = await prisma.courses.findUnique({ where: { id: req.params.id }, include: { modules: { orderBy: { order: "asc" } } } });
    if (!course) throw notFound("Course not found");
    if (req.user?.role !== "ADMIN" && req.user?.role !== "TUTOR" && !course.is_published) throw notFound("Course not found");
    res.json({ ...courseOut(course), modules: course.modules.map(moduleOut) });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/courses/:id/modules", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const course = await prisma.courses.findUnique({ where: { id: req.params.id } });
    if (!course) throw notFound("Course not found");
    const modules = await prisma.modules.findMany({ where: { course_id: course.id }, orderBy: { order: "asc" } });
    const out = [];
    for (const m of modules) {
      const lessons = await prisma.lessons.findMany({ where: { module_id: m.id }, orderBy: { order: "asc" } });
      out.push({ ...moduleOut(m), lessons: lessons.map(lessonOut) });
    }
    res.json({ courseId: course.id, modules: out });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/courses/:courseId/lessons", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const course = await prisma.courses.findUnique({ where: { id: req.params.courseId } });
    if (!course) throw notFound("Course not found");
    const modules = await prisma.modules.findMany({ where: { course_id: course.id } });
    const lessons = await prisma.lessons.findMany({ where: { module_id: { in: modules.map((m) => m.id) } }, orderBy: { order: "asc" } });
    res.json({ lessons: lessons.map(lessonOut) });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/lessons/:id", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const lesson = await prisma.lessons.findUnique({ where: { id: req.params.id } });
    if (!lesson) throw notFound("Lesson not found");
    const assessments = await prisma.assessments.findMany({ where: { lesson_id: lesson.id } });
    const items = await prisma.items.findMany({ where: { assessment_id: { in: assessments.map((a) => a.id) } }, orderBy: { difficulty: "asc" } });
    res.json({
      ...lessonOut(lesson),
      assessments: assessments.map((a) => ({ ...assessmentOut(a) })),
      items: items.map((i) => ({
        id: i.id,
        question: i.question,
        options: i.options,
        correctAnswer: i.correct_answer,
        points: i.points,
        difficulty: i.difficulty,
        explanation: i.explanation,
      })),
    });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/lessons/:id/video", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const lesson = await prisma.lessons.findUnique({ where: { id: req.params.id }, include: { module: true } });
    if (!lesson) throw notFound("Lesson not found");
    const source = lesson.module?.video_url ?? null;
    if (!source) return res.json({ provider: "none", url: null, note: "No video attached to this lesson's module." });
    res.json(signPlaybackUrl(source));
  } catch (err) {
    next(err);
  }
});

coursesRouter.post("/lessons", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      moduleId: z.string(),
      title: z.string().trim().min(1).max(200),
      order: z.number().int().min(0),
      durationSeconds: z.number().int().min(0).optional(),
      content: z.unknown().optional(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const lesson = await prisma.lessons.create({
      data: { module_id: parsed.data.moduleId, title: parsed.data.title, order: parsed.data.order, content: parsed.data.content as never, duration_seconds: parsed.data.durationSeconds ?? null },
    });
    res.status(201).json(lessonOut(lesson));
  } catch (err) {
    next(err);
  }
});

coursesRouter.post("/assessments", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      lessonId: z.string(),
      type: z.enum(["quiz", "assessment", "assignment"]),
      config: z.record(z.string(), z.unknown()),
      maxScore: z.number().optional(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const assessment = await prisma.assessments.create({
      data: { lesson_id: parsed.data.lessonId, type: parsed.data.type, config: parsed.data.config as never, max_score: parsed.data.maxScore ?? null },
    });
    res.status(201).json(assessmentOut(assessment));
  } catch (err) {
    next(err);
  }
});

coursesRouter.post("/progress", requireRoles("STUDENT", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      lessonId: z.string().min(1),
      answers: z.unknown(),
      intendedDifficulty: z.number().int().min(0).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const userId = req.user!.id;
    const lesson = await prisma.lessons.findUnique({ where: { id: parsed.data.lessonId } });
    if (!lesson) throw notFound("Lesson not found");
    if (req.user!.role !== "STUDENT") throw forbidden("Only students may submit answers");
    let submission = await prisma.submissions.findFirst({ where: { lesson_id: lesson.id, student_id: userId } });
    if (submission) {
      submission = await prisma.submissions.update({
        where: { id: submission.id },
        data: { answers: parsed.data.answers as never, difficulty_intended: parsed.data.intendedDifficulty ?? null },
      });
    } else {
      submission = await prisma.submissions.create({
        data: {
          lesson_id: lesson.id,
          student_id: userId,
          answers: parsed.data.answers as never,
          status: "PENDING",
          difficulty_intended: parsed.data.intendedDifficulty ?? null,
        },
      });
    }
    await emitXapi(userId, "answered", `/lessons/${lesson.id}`, {
      lessonId: lesson.id,
      submissionId: submission.id,
      status: submission.status,
    });
    res.status(201).json({ id: submission.id, lessonId: submission.lesson_id, status: submission.status });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/progress", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const submissions = await prisma.submissions.findMany({ where: { student_id: userId }, orderBy: { submitted_at: "desc" }, take: 50 });
    const completions = await prisma.lesson_progress.findMany({ where: { user_id: userId }, orderBy: { completed_at: "desc" } });
    res.json({
      progress: submissions.map((s) => ({
        submissionId: s.id,
        lessonId: s.lesson_id,
        score: s.score,
        status: s.status,
        submittedAt: s.submitted_at ? s.submitted_at.toISOString() : null,
      })),
      completions: completions.map((c) => ({ lessonId: c.lesson_id, completedAt: c.completed_at.toISOString() })),
    });
  } catch (err) {
    next(err);
  }
});

coursesRouter.post("/progress/complete", requireRoles("STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      lessonId: z.string().min(1),
      secondsSpent: z.number().int().min(0).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const userId = req.user!.id;
    const lesson = await prisma.lessons.findUnique({ where: { id: parsed.data.lessonId } });
    if (!lesson) throw notFound("Lesson not found");
    const existing = await prisma.lesson_progress.findUnique({
      where: { user_id_lesson_id: { user_id: userId, lesson_id: lesson.id } },
    });
    const row = await prisma.lesson_progress.upsert({
      where: { user_id_lesson_id: { user_id: userId, lesson_id: lesson.id } },
      update: { seconds_spent: parsed.data.secondsSpent ?? null },
      create: { user_id: userId, lesson_id: lesson.id, seconds_spent: parsed.data.secondsSpent ?? null },
    });
    const firstCompletion = !existing;
    await emitXapi(userId, "completed", `/lessons/${lesson.id}`, { lessonId: lesson.id });
    res.json({ lessonId: lesson.id, completedAt: row.completed_at.toISOString(), firstCompletion });
  } catch (err) {
    next(err);
  }
});

coursesRouter.get("/submissions/pending", requireRoles("TUTOR", "ADMIN"), async (_req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const submissions = await prisma.submissions.findMany({
      where: { status: "PENDING" },
      orderBy: { created_at: "asc" },
      take: 100,
      include: { student: { select: { id: true, email: true } } },
    });
    res.json({
      submissions: submissions.map((s) => ({
        id: s.id,
        lessonId: s.lesson_id,
        studentId: s.student_id,
        studentEmail: s.student.email,
        status: s.status,
        submittedAt: s.submitted_at ? s.submitted_at.toISOString() : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const gradeSchema = z.object({
  score: z.number().min(0),
  status: z.enum(["GRADED", "RETURNED"]).optional(),
  feedback: z.unknown().optional(),
});

coursesRouter.patch("/submissions/:id/grade", requireRoles("TUTOR", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = gradeSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const submission = await prisma.submissions.findUnique({ where: { id: req.params.id } });
    if (!submission) throw notFound("Submission not found");
    const graded = await prisma.submissions.update({
      where: { id: submission.id },
      data: {
        score: parsed.data.score,
        status: parsed.data.status ?? "GRADED",
        feedback: (parsed.data.feedback ?? null) as never,
        graded_at: new Date(),
      },
    });
    const body: SubmissionGradeResponse = {
      id: graded.id,
      lessonId: graded.lesson_id,
      studentId: graded.student_id,
      score: graded.score,
      status: graded.status,
      feedback: (graded.feedback ?? null) as never,
      gradedAt: graded.graded_at ? graded.graded_at.toISOString() : null,
    };
    await notify(graded.student_id, {
      title: "Submission graded",
      body: `Your submission scored ${graded.score ?? 0}.`,
    });
    res.json(body);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Module CRUD
// ---------------------------------------------------------------------------

const moduleCreateSchema = z.object({
  courseId: z.string().min(1, "courseId is required"),
  title: z.string().trim().min(1, "title is required").max(200),
  order: z.number().int().min(0),
  contentUrl: z.string().url().optional(),
  videoUrl: z.string().url().optional(),
});

const moduleUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  order: z.number().int().min(0).optional(),
  contentUrl: z.string().url().optional().nullable(),
  videoUrl: z.string().url().optional().nullable(),
});

coursesRouter.post("/modules", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = moduleCreateSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const course = await prisma.courses.findUnique({ where: { id: parsed.data.courseId } });
    if (!course) throw notFound("Course not found");
    const mod = await prisma.modules.create({
      data: {
        course_id: parsed.data.courseId,
        title: parsed.data.title,
        order: parsed.data.order,
        content_url: parsed.data.contentUrl ?? null,
        video_url: parsed.data.videoUrl ?? null,
      },
    });
    res.status(201).json(moduleOut(mod));
  } catch (err) {
    next(err);
  }
});

coursesRouter.put("/modules/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = moduleUpdateSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const mod = await prisma.modules.findUnique({ where: { id: req.params.id } });
    if (!mod) throw notFound("Module not found");
    const data: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) data.title = parsed.data.title;
    if (parsed.data.order !== undefined) data.order = parsed.data.order;
    if (parsed.data.contentUrl !== undefined) data.content_url = parsed.data.contentUrl;
    if (parsed.data.videoUrl !== undefined) data.video_url = parsed.data.videoUrl;
    const updated = await prisma.modules.update({ where: { id: mod.id }, data: data as never });
    res.json(moduleOut(updated));
  } catch (err) {
    next(err);
  }
});

coursesRouter.delete("/modules/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const mod = await prisma.modules.findUnique({ where: { id: req.params.id }, include: { lessons: true } });
    if (!mod) throw notFound("Module not found");
    if (mod.lessons.length > 0) return next(badRequest("Cannot delete module with existing lessons"));
    await prisma.modules.delete({ where: { id: mod.id } });
    res.status(204).send("");
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Item CRUD
// ---------------------------------------------------------------------------

const itemCreateSchema = z.object({
  assessmentId: z.string().min(1, "assessmentId is required"),
  question: z.unknown(),
  options: z.array(z.unknown()).optional(),
  correctAnswer: z.array(z.unknown()).optional(),
  points: z.number().min(0),
  difficulty: z.number().int().min(0),
  explanation: z.string().optional(),
});

const itemUpdateSchema = z.object({
  question: z.unknown().optional(),
  options: z.array(z.unknown()).optional(),
  correctAnswer: z.array(z.unknown()).optional(),
  points: z.number().min(0).optional(),
  difficulty: z.number().int().min(0).optional(),
  explanation: z.string().optional().nullable(),
});

coursesRouter.post("/items", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = itemCreateSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const assessment = await prisma.assessments.findUnique({ where: { id: parsed.data.assessmentId } });
    if (!assessment) throw notFound("Assessment not found");
    const item = await prisma.items.create({
      data: {
        assessment_id: parsed.data.assessmentId,
        question: parsed.data.question as never,
        options: (parsed.data.options ?? []) as never,
        correct_answer: (parsed.data.correctAnswer ?? []) as never,
        points: parsed.data.points,
        difficulty: parsed.data.difficulty,
        explanation: parsed.data.explanation ?? null,
      },
    });
    res.status(201).json({
      id: item.id,
      assessmentId: item.assessment_id,
      question: item.question,
      options: item.options,
      correctAnswer: item.correct_answer,
      points: item.points,
      difficulty: item.difficulty,
      explanation: item.explanation,
    });
  } catch (err) {
    next(err);
  }
});

coursesRouter.put("/items/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = itemUpdateSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const item = await prisma.items.findUnique({ where: { id: req.params.id } });
    if (!item) throw notFound("Item not found");
    const data: Record<string, unknown> = {};
    if (parsed.data.question !== undefined) data.question = parsed.data.question;
    if (parsed.data.options !== undefined) data.options = parsed.data.options;
    if (parsed.data.correctAnswer !== undefined) data.correct_answer = parsed.data.correctAnswer;
    if (parsed.data.points !== undefined) data.points = parsed.data.points;
    if (parsed.data.difficulty !== undefined) data.difficulty = parsed.data.difficulty;
    if (parsed.data.explanation !== undefined) data.explanation = parsed.data.explanation;
    const updated = await prisma.items.update({ where: { id: item.id }, data: data as never });
    res.json({
      id: updated.id,
      assessmentId: updated.assessment_id,
      question: updated.question,
      options: updated.options,
      correctAnswer: updated.correct_answer,
      points: updated.points,
      difficulty: updated.difficulty,
      explanation: updated.explanation,
    });
  } catch (err) {
    next(err);
  }
});

coursesRouter.delete("/items/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.items.findUnique({ where: { id: req.params.id } });
    if (!item) throw notFound("Item not found");
    await prisma.items.delete({ where: { id: item.id } });
    res.status(204).send("");
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Certificates
// ---------------------------------------------------------------------------

coursesRouter.get("/certificates/:courseId/:userId", requireRoles("ADMIN", "TUTOR", "STUDENT", "PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const { courseId, userId } = req.params;
    if (req.user!.role === "STUDENT" && req.params.userId !== req.user!.id) {
      throw forbidden("You can only view your own certificate");
    }
    const modules = await prisma.modules.findMany({ where: { course_id: courseId } });
    const moduleIds = modules.map((m) => m.id);
    const lessons = await prisma.lessons.findMany({ where: { module_id: { in: moduleIds } } });
    const lessonIds = lessons.map((l) => l.id);
    const progress = await prisma.lesson_progress.findMany({ where: { user_id: userId, lesson_id: { in: lessonIds } } });
    if (progress.length >= lessons.length && lessons.length > 0) {
      const cert = await prisma.certificates.upsert({
        where: { user_id_course_id: { user_id: userId, course_id: courseId } },
        update: {},
        create: { user_id: userId, course_id: courseId },
      });
      return res.json({ certificateId: cert.id, courseId, userId, issuedAt: cert.issued_at.toISOString(), complete: true });
    }
    return res.json({ complete: false, completedLessons: progress.length, totalLessons: lessons.length });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Bunny video upload
// ---------------------------------------------------------------------------

coursesRouter.post("/modules/:id/video", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ title: z.string().trim().min(1).max(200) }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));

    const { VIDEO_PROVIDER, BUNNY_LIBRARY_ID, BUNNY_API_KEY } = env;
    if (VIDEO_PROVIDER !== "bunny" || !BUNNY_LIBRARY_ID || !BUNNY_API_KEY) {
      return res.status(501).json({ error: { code: "NOT_IMPLEMENTED", message: "Bunny Stream not configured. Set VIDEO_PROVIDER=bunny, BUNNY_LIBRARY_ID, BUNNY_API_KEY." } });
    }

    const mod = await prisma.modules.findUnique({ where: { id: req.params.id } });
    if (!mod) throw notFound("Module not found");

    const bunnyRes = await fetch(`https://video.bunnycdn.com/library/${BUNNY_LIBRARY_ID}/videos`, {
      method: "POST",
      headers: { "AccessKey": BUNNY_API_KEY, "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ title: parsed.data.title }),
    });
    if (!bunnyRes.ok) {
      const txt = await bunnyRes.text();
      return res.status(502).json({ error: { code: "UPSTREAM_ERROR", message: `Bunny API error: ${txt}` } });
    }
    const bunnyData = await bunnyRes.json() as { guid: string };
    const guid = bunnyData.guid;

    await prisma.modules.update({ where: { id: mod.id }, data: { video_url: guid } });

    res.json({
      moduleId: mod.id,
      videoGuid: guid,
      uploadUrl: `https://video.bunnycdn.com/library/${BUNNY_LIBRARY_ID}/videos/${guid}`,
    });
  } catch (err) {
    next(err);
  }
});

export { prisma };
