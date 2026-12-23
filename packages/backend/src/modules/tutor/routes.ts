import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest, notFound } from "../../errors/AppError";
import { logAudit } from "../../lib/audit";
import { notify } from "../../lib/notify";
import { env } from "../../config/env";
import { logger } from "../../lib/logger";

export const tutorRouter: Router = Router();
tutorRouter.use(sessionAuth);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const applySchema = z.object({
  resumeUrl: z.string().url().optional(),
  subjects: z.array(z.string().min(1)).min(1, "At least one subject is required"),
  availabilityDays: z.array(z.string().min(1)).min(1, "At least one day is required"),
  availabilityHours: z.string().min(1, "Availability hours are required"),
  experienceYears: z.number().int().min(0).max(60),
});

async function generateAiSummary(
  subjects: string[],
  availabilityDays: string[],
  experienceYears: number,
): Promise<string> {
  const template = `Tutor with ${experienceYears} years experience in ${subjects.join(", ")}. Available ${availabilityDays.join(", ")}.`;

  if (!env.FREE_LLM_API_KEY) {
    return template;
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.FREE_LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: "meta-llama/llama-3.2-3b-instruct:free",
        messages: [
          {
            role: "system",
            content:
              "You are a concise summarizer. Respond with a single sentence of 200 characters or less.",
          },
          {
            role: "user",
            content: `Summarize this tutor profile in under 200 chars: ${template}`,
          },
        ],
        max_tokens: 80,
      }),
    });

    if (!response.ok) {
      logger.warn({ status: response.status }, "LLM API returned non-OK status, using template");
      return template;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (content && content.length > 0) {
      return content.slice(0, 200);
    }
    return template;
  } catch (err) {
    logger.warn({ err }, "LLM API call failed, using template summary");
    return template;
  }
}

function serializeApplication(app: {
  id: string;
  user_id: string;
  resume_url: string | null;
  subjects: unknown;
  availability: unknown;
  experience_years: number;
  parsed_skills: unknown;
  ai_summary: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  user?: { email: string };
}) {
  return {
    id: app.id,
    userId: app.user_id,
    resumeUrl: app.resume_url,
    subjects: app.subjects,
    availability: app.availability,
    experienceYears: app.experience_years,
    parsedSkills: app.parsed_skills,
    aiSummary: app.ai_summary,
    status: app.status,
    reviewedBy: app.reviewed_by,
    reviewedAt: app.reviewed_at ? app.reviewed_at.toISOString() : null,
    createdAt: app.created_at.toISOString(),
    updatedAt: app.updated_at.toISOString(),
    ...(app.user ? { user: { email: app.user.email } } : {}),
  };
}

// ---------------------------------------------------------------------------
// POST /tutor/apply — TUTOR role
// ---------------------------------------------------------------------------

tutorRouter.post(
  "/tutor/apply",
  requireRoles("TUTOR"),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = applySchema.safeParse(req.body);
      if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));

      const { resumeUrl, subjects, availabilityDays, availabilityHours, experienceYears } =
        parsed.data;

      const aiSummary = await generateAiSummary(subjects, availabilityDays, experienceYears);

      // Guard: preserve reviewed state — approved/rejected applications cannot be
      // silently reset to pending. The tutor must contact support or an admin must
      // reset the status first.
      const existing = await prisma.tutor_applications.findUnique({
        where: { user_id: req.user!.id },
        select: { status: true, reviewed_by: true, reviewed_at: true },
      });
      if (existing && existing.status !== "pending") {
        return res.status(409).json({
          code: "CONFLICT",
          message: `Your application has already been ${existing.status}. Contact an administrator to reopen it.`,
          status: existing.status,
        });
      }

      const application = await prisma.tutor_applications.upsert({
        where: { user_id: req.user!.id },
        update: {
          resume_url: resumeUrl ?? null,
          subjects: subjects as never,
          availability: { days: availabilityDays, hours: availabilityHours } as never,
          experience_years: experienceYears,
          ai_summary: aiSummary,
          status: "pending",
        },
        create: {
          user_id: req.user!.id,
          resume_url: resumeUrl ?? null,
          subjects: subjects as never,
          availability: { days: availabilityDays, hours: availabilityHours } as never,
          experience_years: experienceYears,
          ai_summary: aiSummary,
          status: "pending",
        },
      });

      // Notify all ADMIN users
      const admins = await prisma.users.findMany({
        where: { role: "ADMIN" },
        select: { id: true },
      });
      for (const admin of admins) {
        await notify(admin.id, {
          title: "New Tutor Application",
          body: `A new tutor application has been submitted.`,
        });
      }

      await logAudit(req, "tutor.apply", "tutor_applications", application.id);

      res.status(201).json(serializeApplication(application));
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /tutor/application — TUTOR role (own application)
// ---------------------------------------------------------------------------

tutorRouter.get(
  "/tutor/application",
  requireRoles("TUTOR"),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const application = await prisma.tutor_applications.findUnique({
        where: { user_id: req.user!.id },
      });
      if (!application) throw notFound("Application not found");
      res.json(serializeApplication(application));
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /tutor/applications — ADMIN role, paginated
// ---------------------------------------------------------------------------

tutorRouter.get(
  "/tutor/applications",
  requireRoles("ADMIN"),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const status =
        typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
      const limit = Math.min(Number(req.query.limit) || 20, 100);
      const offset = Number(req.query.offset) || 0;

      const [applications, total] = await prisma.$transaction([
        prisma.tutor_applications.findMany({
          where: status ? { status } : undefined,
          skip: offset,
          take: limit,
          orderBy: { created_at: "desc" },
          include: { user: { select: { email: true } } },
        }),
        prisma.tutor_applications.count({
          where: status ? { status } : undefined,
        }),
      ]);

      res.json({
        applications: applications.map(serializeApplication),
        total,
        limit,
        offset,
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// PATCH /tutor/applications/:id — ADMIN role
// ---------------------------------------------------------------------------

const patchSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]),
});

tutorRouter.patch(
  "/tutor/applications/:id",
  requireRoles("ADMIN"),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = patchSchema.safeParse(req.body);
      if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));

      const existing = await prisma.tutor_applications.findUnique({
        where: { id: req.params.id },
      });
      if (!existing) throw notFound("Application not found");

      const updated = await prisma.tutor_applications.update({
        where: { id: req.params.id },
        data: {
          status: parsed.data.status,
          reviewed_by: req.user!.id,
          reviewed_at: new Date(),
        },
        include: { user: { select: { email: true } } },
      });

      await notify(existing.user_id, {
        title: "Tutor Application Update",
        body: `Your tutor application status has been updated to: ${parsed.data.status}.`,
      });

      await logAudit(req, "tutor.application.review", "tutor_applications", updated.id, {
        status: parsed.data.status,
      });

      res.json(serializeApplication(updated));
    } catch (err) {
      next(err);
    }
  },
);
