import { Router, type Response, type NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { badRequest } from "../../errors/AppError";
import { notify } from "../../lib/notify";

export const notificationsRouter: Router = Router();
notificationsRouter.use(sessionAuth);

const notifOut = (n: { id: string; channel: string; title: string; body: string; read_at: Date | null; created_at: Date }) => ({
  id: n.id,
  channel: n.channel,
  title: n.title,
  body: n.body,
  read: Boolean(n.read_at),
  createdAt: n.created_at.toISOString(),
});

notificationsRouter.get("/notifications", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.notifications.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: "desc" },
      take: 100,
    });
    res.json({ notifications: items.map(notifOut), unread: items.filter((n) => !n.read_at).length });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/notifications/read-all", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    await prisma.notifications.updateMany({ where: { user_id: req.user!.id, read_at: null }, data: { read_at: new Date() } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/notifications/:id/read", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.notifications.findFirst({ where: { id: req.params.id, user_id: req.user!.id } });
    if (!item) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Notification not found" } });
    await prisma.notifications.update({ where: { id: item.id }, data: { read_at: new Date() } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const prefsSchema = z.object({
  channels: z.array(z.string()).optional(),
  muted: z.array(z.string()).optional(),
});

notificationsRouter.get("/notifications/prefs", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const prefs = await prisma.notification_prefs.findUnique({ where: { user_id: req.user!.id } });
    res.json({
      channels: prefs && Array.isArray(prefs.channels) ? prefs.channels : [],
      muted: prefs && Array.isArray(prefs.muted) ? prefs.muted : [],
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.put("/notifications/prefs", requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = prefsSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const data: Record<string, unknown> = {};
    if (parsed.data.channels) data.channels = parsed.data.channels;
    if (parsed.data.muted) data.muted = parsed.data.muted;
    const prefs = await prisma.notification_prefs.upsert({
      where: { user_id: req.user!.id },
      update: data as never,
      create: {
        user_id: req.user!.id,
        channels: parsed.data.channels ?? [],
        muted: parsed.data.muted ?? [],
      },
    });
    res.json({
      channels: Array.isArray(prefs.channels) ? prefs.channels : [],
      muted: Array.isArray(prefs.muted) ? prefs.muted : [],
    });
  } catch (err) {
    next(err);
  }
});

const sendSchema = z.object({
  userId: z.string().min(1, "userId is required"),
  title: z.string().min(1, "title is required"),
  body: z.string().max(2000).optional(),
  channel: z.string().optional(),
});

notificationsRouter.post("/notifications/send", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = sendSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const user = await prisma.users.findUnique({ where: { id: parsed.data.userId } });
    if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "User not found" } });
    await notify(user.id, { title: parsed.data.title, body: parsed.data.body, channel: parsed.data.channel });
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export { prisma };