import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { AppError, notFound, badRequest } from "../../errors/AppError";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import type { ClassEnrollmentResponse } from "@al/shared";
type ClassModel = NonNullable<Awaited<ReturnType<typeof prisma.classes.findFirst>>>;
type ClassArmModel = NonNullable<Awaited<ReturnType<typeof prisma.class_arms.findFirst>>>;

export const classesRouter: Router = Router();
classesRouter.use(sessionAuth);

// --- response serializers ---

const armToResponse = (a: ClassArmModel) => ({
  id: a.id,
  classId: a.class_id,
  armName: a.arm_name,
  assignedTutorId: a.assigned_tutor_id,
  config: a.config ?? {},
  createdAt: a.created_at.toISOString(),
});

const classToResponse = (c: ClassModel) => ({
  id: c.id,
  name: c.name,
  code: c.code,
  description: c.description,
  level: c.level,
  isPublished: c.is_published,
  createdAt: c.created_at.toISOString(),
  updatedAt: c.updated_at.toISOString(),
});

// --- schemas ---

const classSchema = z.object({
  name: z.string().trim().min(1, "Class name is required").max(100),
  code: z.string().trim().min(1, "Class code is required").max(50),
  description: z.string().trim().max(500).optional(),
  level: z.string().trim().max(50).optional(),
  isPublished: z.boolean().optional(),
});

const armSchema = z.object({
  armName: z.string().trim().min(1, "Arm name is required").max(50),
  assignedTutorId: z.string().min(1).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

// --- routes ---

classesRouter.get("/classes", requireRoles("ADMIN", "TUTOR", "STUDENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    // ?tutorId= filters to classes that have at least one arm assigned to that tutor.
    // Tutors may only filter by their own id; ADMINs may filter by any id.
    const tutorIdParam = typeof req.query.tutorId === "string" ? req.query.tutorId : undefined;
    if (tutorIdParam && req.user!.role === "TUTOR" && tutorIdParam !== req.user!.id) {
      return res.json({ classes: [] }); // silently return empty rather than leaking other tutors' info
    }
    const where = tutorIdParam
      ? { class_arms: { some: { assigned_tutor_id: tutorIdParam } } }
      : undefined;
    const classes = await prisma.classes.findMany({
      where,
      include: { class_arms: { orderBy: { arm_name: "asc" } } },
      orderBy: { name: "asc" },
    });
    res.json({ classes: classes.map((c) => ({ ...classToResponse(c), class_arms: c.class_arms.map(armToResponse) })) });
  } catch (err) {
    next(err);
  }
});

classesRouter.post("/classes", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = classSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const data = parsed.data;
    const existing = await prisma.classes.findUnique({ where: { code: data.code } });
    if (existing) throw new AppError(409, "CONFLICT", `Class code '${data.code}' is already used`);
    const cls = await prisma.classes.create({
      data: { name: data.name, code: data.code, description: data.description ?? "", level: data.level ?? "", is_published: data.isPublished ?? false },
    });
    await logAuditFromReq(req, "class.create", "class", cls.id, { name: cls.name });
    res.status(201).json(classToResponse(cls));
  } catch (err) {
    next(err);
  }
});

classesRouter.get("/classes/:id/arms", requireRoles("ADMIN", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const arms = await prisma.class_arms.findMany({ where: { class_id: req.params.id }, orderBy: { arm_name: "asc" } });
    res.json({ arms: arms.map(armToResponse) });
  } catch (err) {
    next(err);
  }
});

classesRouter.post("/classes/:id/arms", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = armSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const cls = await prisma.classes.findUnique({ where: { id: req.params.id } });
    if (!cls) throw notFound("Class not found");
    const arm = await prisma.class_arms.create({
      data: { class_id: cls.id, arm_name: parsed.data.armName, assigned_tutor_id: parsed.data.assignedTutorId ?? null, config: (parsed.data.config ?? {}) as never },
    });
    res.status(201).json(armToResponse(arm));
  } catch (err) {
    next(err);
  }
});

classesRouter.put("/class_arms/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = armSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const arm = await prisma.class_arms.findUnique({ where: { id: req.params.id } });
    if (!arm) throw notFound("Class arm not found");
    const data: Record<string, unknown> = {};
    if (parsed.data.armName) data.arm_name = parsed.data.armName;
    if (parsed.data.assignedTutorId !== undefined) data.assigned_tutor_id = parsed.data.assignedTutorId || null;
    if (parsed.data.config) data.config = parsed.data.config;
    const updated = await prisma.class_arms.update({ where: { id: arm.id }, data: data as never });
    res.json(armToResponse(updated));
  } catch (err) {
    next(err);
  }
});

classesRouter.delete("/class_arms/:id", requireRoles("ADMIN"), async (req: AuthedRequest, _res: Response, next: NextFunction) => {
  try {
    await prisma.class_arms.delete({ where: { id: req.params.id } });
    _res.status(204).send("");
  } catch (err) {
    next(err);
  }
});

classesRouter.get("/classes/:id/enrollments", requireRoles("ADMIN", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const cls = await prisma.classes.findUnique({ where: { id: req.params.id } });
    if (!cls) throw notFound("Class not found");
    const enrollments = await prisma.class_enrollments.findMany({
      where: { class_id: cls.id },
      include: { user: { select: { id: true, email: true, role: true, display_name: true } } },
      orderBy: { enrolled_at: "asc" },
    });
    res.json({
      enrollments: enrollments.map((e) => ({
        id: e.id,
        classId: e.class_id,
        userId: e.user_id,
        enrolledAt: e.enrolled_at.toISOString(),
        user: { id: e.user.id, email: e.user.email, role: e.user.role, displayName: e.user.display_name },
      })),
    });
  } catch (err) {
    next(err);
  }
});

const enrollmentSchema = z.object({ userId: z.string().min(1, "userId is required") });

classesRouter.post("/classes/:id/enrollments", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = enrollmentSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const cls = await prisma.classes.findUnique({ where: { id: req.params.id } });
    if (!cls) throw notFound("Class not found");
    const user = await prisma.users.findUnique({ where: { id: parsed.data.userId } });
    if (!user) throw notFound("User not found");
    const enrollment = await prisma.class_enrollments.upsert({
      where: { class_id_user_id: { class_id: cls.id, user_id: user.id } },
      update: {},
      create: { class_id: cls.id, user_id: user.id },
      include: { user: { select: { id: true, email: true, role: true, display_name: true } } },
    });
    await logAuditFromReq(req, "class.enroll", "class", cls.id, { userId: user.id });
    await notify(user.id, { title: "Class enrollment", body: `You were enrolled in ${cls.name}.` });
    const body: ClassEnrollmentResponse = {
      id: enrollment.id,
      classId: enrollment.class_id,
      userId: enrollment.user_id,
      enrolledAt: enrollment.enrolled_at.toISOString(),
      user: { id: enrollment.user.id, email: enrollment.user.email, role: enrollment.user.role, displayName: enrollment.user.display_name },
    };
    res.status(201).json(body);
  } catch (err) {
    next(err);
  }
});

classesRouter.delete("/classes/:id/enrollments/:userId", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const cls = await prisma.classes.findUnique({ where: { id: req.params.id } });
    if (!cls) throw notFound("Class not found");
    await prisma.class_enrollments.deleteMany({ where: { class_id: cls.id, user_id: req.params.userId } });
    res.status(204).send("");
  } catch (err) {
    next(err);
  }
});

import { logAudit as logAuditFromReq } from "../../lib/audit";
import { notify } from "../../lib/notify";
export { prisma };
export type { Role } from "@al/shared";
