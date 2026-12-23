import { Router, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { sessionAuth, requireRoles, type AuthedRequest } from '../../middleware/auth';
import { queues } from '../../lib/queue';
import { badRequest, notFound } from '../../errors/AppError';

export const newsRouter: Router = Router();
newsRouter.use(sessionAuth);

// POST /news/ingest — ADMIN only, enqueues a one-off ingest
newsRouter.post(
  '/news/ingest',
  requireRoles('ADMIN'),
  async (_req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      await queues.news.add('news-ingest', {}, {
        jobId: `news-ingest-manual-${Date.now()}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
      });
      res.json({ queued: true, message: 'Ingest job enqueued' });
    } catch (err) {
      next(err);
    }
  },
);

// GET /news — authenticated, supports ?topics=&limit=&offset=&status=
newsRouter.get(
  '/news',
  requireRoles('STUDENT', 'TUTOR', 'PARENT', 'ADMIN'),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const querySchema = z.object({
        topics: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        offset: z.coerce.number().int().min(0).default(0),
        status: z.enum(['approved', 'pending', 'rejected']).default('approved'),
      });
      const parsed = querySchema.safeParse(req.query);
      if (!parsed.success) return next(badRequest('Invalid query params', parsed.error.issues));
      const { topics, limit, offset, status } = parsed.data;

      // Non-admins can only query approved items
      const effectiveStatus = req.user!.role !== 'ADMIN' ? 'approved' : status;

      const where: Record<string, unknown> = { status: effectiveStatus };

      const [items, total] = await prisma.$transaction([
        prisma.news_items.findMany({
          where,
          orderBy: { published_at: 'desc' },
          skip: offset,
          take: limit,
        }),
        prisma.news_items.count({ where }),
      ]);

      // Post-filter by topics if requested (JSON array overlap)
      const topicList = topics ? topics.split(',').map((t) => t.trim()).filter(Boolean) : [];
      const filtered = topicList.length > 0
        ? items.filter((item) => {
            const itemTopics = Array.isArray(item.topics) ? (item.topics as string[]) : [];
            return itemTopics.some((t) => topicList.includes(t));
          })
        : items;

      res.json({
        items: filtered.map((item) => ({
          id: item.id,
          sourceName: item.source_name,
          title: item.title,
          description: item.description,
          url: item.url,
          topics: Array.isArray(item.topics) ? item.topics : [],
          publishedAt: item.published_at.toISOString(),
          safeScore: item.safe_score,
          status: item.status,
        })),
        total,
      });
    } catch (err) {
      next(err);
    }
  },
);

// PATCH /news/items/:id — ADMIN only, approve or reject
newsRouter.patch(
  '/news/items/:id',
  requireRoles('ADMIN'),
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const bodySchema = z.object({
        status: z.enum(['approved', 'rejected', 'pending']),
      });
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) return next(badRequest('Invalid request body', parsed.error.issues));
      const existing = await prisma.news_items.findUnique({ where: { id: req.params.id } });
      if (!existing) return next(notFound('News item not found'));
      const item = await prisma.news_items.update({
        where: { id: req.params.id },
        data: { status: parsed.data.status },
      });
      res.json({
        id: item.id,
        sourceName: item.source_name,
        title: item.title,
        url: item.url,
        status: item.status,
        safeScore: item.safe_score,
        topics: Array.isArray(item.topics) ? item.topics : [],
        publishedAt: item.published_at.toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },
);
