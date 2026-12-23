import Parser from 'rss-parser';
import { type Job } from 'bullmq';
import { Queue } from 'bullmq';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import { logger } from '../lib/logger';

const SEED_SOURCES = [
  { name: 'MIT News Technology', url: 'https://news.mit.edu/rss/topic/technology', topics: ['Technology', 'Science'] },
  { name: 'BBC Learning English', url: 'http://www.bbc.co.uk/worldservice/learningenglish/general/rss/', topics: ['Education'] },
  { name: 'Physics Today', url: 'https://physicstoday.scitation.org/rss/site_6/26.xml', topics: ['Science'] },
  { name: 'Hacker News Education', url: 'https://hnrss.org/frontpage?q=education', topics: ['Technology', 'Education'] },
];

const BLOCKLIST = ['violence', 'adult', 'explicit', 'nsfw', 'gore', 'gambling'];

const TOPIC_MAP: Record<string, string[]> = {
  Science: ['science', 'physics', 'chemistry', 'biology'],
  Technology: ['tech', 'software', 'ai', 'code'],
  Education: ['learn', 'study', 'school', 'university', 'course'],
  Community: ['community', 'meetup', 'event', 'local'],
};

function computeSafeScore(title: string, description: string): number {
  const text = `${title} ${description}`.toLowerCase();
  return BLOCKLIST.some((w) => text.includes(w)) ? 0.0 : 1.0;
}

function classifyTopics(title: string): string[] {
  const lower = title.toLowerCase();
  const matched: string[] = [];
  for (const [topic, keywords] of Object.entries(TOPIC_MAP)) {
    if (keywords.some((kw) => lower.includes(kw))) matched.push(topic);
  }
  return matched.length > 0 ? matched : ['General'];
}

export async function runNewsIngestJob(_job: Job): Promise<{ ingested: number; skipped: number; flagged: number }> {
  const parser = new Parser();
  let sources = await prisma.news_feed_sources.findMany({ where: { is_active: true } });
  if (sources.length === 0) {
    // Seed the sources table on first run
    for (const s of SEED_SOURCES) {
      await prisma.news_feed_sources.upsert({
        where: { name: s.name },
        update: {},
        create: { name: s.name, url: s.url, topics: s.topics },
      });
    }
    sources = await prisma.news_feed_sources.findMany({ where: { is_active: true } });
  }

  let ingested = 0;
  let skipped = 0;
  let flagged = 0;

  for (const source of sources) {
    try {
      const feed = await parser.parseURL(source.url);
      for (const item of feed.items ?? []) {
        const url = item.link ?? item.guid;
        if (!url) { skipped++; continue; }
        const title = item.title ?? '';
        const description = item.contentSnippet ?? item.content ?? item.summary ?? '';
        const publishedAt = item.pubDate ? new Date(item.pubDate) : new Date();
        const safeScore = computeSafeScore(title, description);
        const topics = classifyTopics(title);
        const status = safeScore < 0.5 ? 'pending' : 'approved';
        if (status === 'pending') flagged++;
        await prisma.news_items.upsert({
          where: { url },
          update: {},
          create: { source_name: source.name, title, description, url, topics, published_at: publishedAt, safe_score: safeScore, status },
        });
        ingested++;
      }
    } catch (err) {
      logger.warn({ err, source: source.name }, 'newsIngest: failed to fetch source');
      skipped++;
    }
  }

  logger.info({ ingested, skipped, flagged }, 'newsIngest: job complete');
  return { ingested, skipped, flagged };
}

const redisConnection = { url: env.REDIS_URL, maxRetriesPerRequest: 1 };
const newsQueue = new Queue('news', { connection: redisConnection });

export async function scheduleNewsIngest(): Promise<void> {
  await newsQueue.add(
    'news-ingest',
    {},
    {
      jobId: 'news-ingest-recurring',
      repeat: { pattern: '0 * * * *' },
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
    },
  );
  logger.info('newsIngest: recurring hourly job scheduled');
}
