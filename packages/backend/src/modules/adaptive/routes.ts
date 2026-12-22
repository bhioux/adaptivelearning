import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest, notFound } from "../../errors/AppError";
import { emitXapi } from "../../lib/xapi";
import { estimateAbility, mastery, selectNextItem } from "./engine";

export const adaptiveRouter: Router = Router();
adaptiveRouter.use(sessionAuth);

async function abilityForStudent(studentId: string, lessonId: string): Promise<number> {
  const submissions = await prisma.submissions.findMany({
    where: { student_id: studentId, lesson_id: lessonId, score: { not: null } },
  });
  const ratios = submissions.map((s) => {
    const max = 100;
    return Math.max(0, Math.min(1, (s.score ?? 0) / max));
  });
  return estimateAbility(ratios);
}

adaptiveRouter.get("/adaptive/mastery/:lessonId", requireRoles("STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const lesson = await prisma.lessons.findUnique({ where: { id: req.params.lessonId } });
    if (!lesson) throw notFound("Lesson not found");
    const ability = await abilityForStudent(req.user!.id, lesson.id);
    res.json({ lessonId: lesson.id, ability, mastery: mastery(ability) });
  } catch (err) {
    next(err);
  }
});

const nextSchema = z.object({
  lessonId: z.string().min(1, "lessonId is required"),
  answeredItemIds: z.array(z.string()).optional(),
});

adaptiveRouter.post("/adaptive/next", requireRoles("STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = nextSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const lesson = await prisma.lessons.findUnique({ where: { id: parsed.data.lessonId } });
    if (!lesson) throw notFound("Lesson not found");

    const assessments = await prisma.assessments.findMany({ where: { lesson_id: lesson.id } });
    const items = await prisma.items.findMany({
      where: { assessment_id: { in: assessments.map((a) => a.id) } },
      orderBy: { difficulty: "asc" },
    });
    const ability = await abilityForStudent(req.user!.id, lesson.id);
    const answered = new Set(parsed.data.answeredItemIds ?? []);
    const nextItem = selectNextItem(
      items.map((i) => ({ id: i.id, difficulty: i.difficulty, question: i.question, options: i.options })),
      ability,
      answered,
    );

    await emitXapi(req.user!.id, "selected", `/lessons/${lesson.id}`, {
      lessonId: lesson.id,
      ability,
      nextItemId: nextItem?.id ?? null,
    });

    res.json({
      lessonId: lesson.id,
      ability,
      mastery: mastery(ability),
      item: nextItem
        ? { id: nextItem.id, difficulty: nextItem.difficulty, question: nextItem.question, options: nextItem.options }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

export { prisma };