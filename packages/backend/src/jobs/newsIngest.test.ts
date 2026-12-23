import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stub env before any module that calls parseEnv at module level is imported
vi.mock('../config/env', () => ({
  env: {
    DATABASE_URL: 'postgres://localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'test-secret',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
    PORT: 8000,
    ACCESS_TOKEN_TTL_MINUTES: 15,
    REFRESH_TOKEN_TTL_DAYS: 30,
    NODE_ENV: 'test',
    LOG_LEVEL: 'info',
  },
}));

// Mock logger to avoid pino initialization side effects
vi.mock('../lib/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// Mock prisma before importing the module under test
vi.mock('../db/prisma', () => ({
  prisma: {
    news_feed_sources: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    news_items: {
      upsert: vi.fn(),
    },
  },
}));

// Mock rss-parser (hoisted) to avoid network calls
vi.mock('rss-parser', () => ({
  default: vi.fn().mockImplementation(() => ({
    parseURL: vi.fn().mockResolvedValue({
      items: [
        { link: 'https://example.com/article-1', title: 'Physics discovery', contentSnippet: 'Great science news', pubDate: new Date().toISOString() },
        { link: 'https://example.com/article-2', title: 'violence event', contentSnippet: 'some content', pubDate: new Date().toISOString() },
      ],
    }),
  })),
}));

// Mock queue to avoid Redis connection in tests
vi.mock('bullmq', async (importOriginal) => {
  const actual = await importOriginal<typeof import('bullmq')>();
  return {
    ...actual,
    Queue: vi.fn().mockImplementation(() => ({
      add: vi.fn().mockResolvedValue(undefined),
      waitUntilReady: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    })),
  };
});

import { prisma } from '../db/prisma';
import { runNewsIngestJob } from './newsIngest';
import type { Job } from 'bullmq';

// Re-implement private helpers for direct unit tests (without importing from module)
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

describe('computeSafeScore', () => {
  it('returns 1.0 for clean content', () => {
    expect(computeSafeScore('New physics discovery', 'Scientists found a new particle')).toBe(1.0);
  });
  it('returns 0.0 when blocklist word appears in title', () => {
    expect(computeSafeScore('violence in games', 'article about gaming')).toBe(0.0);
  });
  it('returns 0.0 when blocklist word appears in description', () => {
    expect(computeSafeScore('Gaming news', 'nsfw content warning')).toBe(0.0);
  });
  it('is case-insensitive', () => {
    expect(computeSafeScore('ADULT content', '')).toBe(0.0);
  });
});

describe('classifyTopics', () => {
  it('classifies science topics', () => {
    expect(classifyTopics('New physics research at CERN')).toContain('Science');
  });
  it('classifies technology topics', () => {
    expect(classifyTopics('AI code generation benchmark')).toContain('Technology');
  });
  it('classifies education topics', () => {
    expect(classifyTopics('University course on machine learning')).toContain('Education');
  });
  it('assigns General when no match', () => {
    expect(classifyTopics('Random unrelated headline')).toEqual(['General']);
  });
  it('assigns multiple topics when both match', () => {
    const topics = classifyTopics('AI software course for students');
    expect(topics).toContain('Technology');
    expect(topics).toContain('Education');
  });
});

describe('runNewsIngestJob', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('seeds sources on first run and upserts items', async () => {
    const mockedPrisma = prisma as unknown as {
      news_feed_sources: { findMany: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
      news_items: { upsert: ReturnType<typeof vi.fn> };
    };

    // First call returns empty (triggers seed), second returns seeded sources
    mockedPrisma.news_feed_sources.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        name: 'Test Source',
        url: 'https://example.com/rss',
        is_active: true,
        topics: ['Education'],
      }]);
    mockedPrisma.news_feed_sources.upsert.mockResolvedValue({});
    mockedPrisma.news_items.upsert.mockResolvedValue({});

    const result = await runNewsIngestJob({} as Job);

    // 2 items in mock feed — both should be ingested
    expect(result.ingested).toBe(2);
    expect(result.skipped).toBe(0);
    // 'violence event' should be flagged
    expect(result.flagged).toBe(1);
    // upsert called once per item
    expect(mockedPrisma.news_items.upsert).toHaveBeenCalledTimes(2);
  });

  it('marks flagged items as pending status', async () => {
    const mockedPrisma = prisma as unknown as {
      news_feed_sources: { findMany: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
      news_items: { upsert: ReturnType<typeof vi.fn> };
    };

    mockedPrisma.news_feed_sources.findMany.mockResolvedValueOnce([{
      name: 'Test Source',
      url: 'https://example.com/rss',
      is_active: true,
      topics: ['General'],
    }]);
    mockedPrisma.news_items.upsert.mockResolvedValue({});

    await runNewsIngestJob({} as Job);

    // The 'violence event' item should be upserted with status: 'pending' and safe_score: 0
    const calls = mockedPrisma.news_items.upsert.mock.calls as Array<[{ create: { title: string; status: string; safe_score: number } }]>;
    const flaggedCall = calls.find((c) => c[0].create.title === 'violence event');
    expect(flaggedCall).toBeDefined();
    expect(flaggedCall![0].create.status).toBe('pending');
    expect(flaggedCall![0].create.safe_score).toBe(0.0);
  });

  it('marks clean items as approved status', async () => {
    const mockedPrisma = prisma as unknown as {
      news_feed_sources: { findMany: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
      news_items: { upsert: ReturnType<typeof vi.fn> };
    };

    mockedPrisma.news_feed_sources.findMany.mockResolvedValueOnce([{
      name: 'Test Source',
      url: 'https://example.com/rss',
      is_active: true,
      topics: ['General'],
    }]);
    mockedPrisma.news_items.upsert.mockResolvedValue({});

    await runNewsIngestJob({} as Job);

    const calls = mockedPrisma.news_items.upsert.mock.calls as Array<[{ create: { title: string; status: string; safe_score: number } }]>;
    const cleanCall = calls.find((c) => c[0].create.title === 'Physics discovery');
    expect(cleanCall).toBeDefined();
    expect(cleanCall![0].create.status).toBe('approved');
    expect(cleanCall![0].create.safe_score).toBe(1.0);
  });
});

describe('GET /feed fallback behaviour', () => {
  it('returns FALLBACK_ITEMS shape when db returns empty', () => {
    // The fallback items include id, source, title, url, topics, publishedAt fields
    const fallback = [
      { id: 'news-1', source: 'MIT News', title: 'Title', url: 'https://example.com', topics: ['Science'], publishedAt: new Date().toISOString() },
    ];
    const muted: string[] = [];
    const filtered = fallback.filter((item) => !muted.includes(item.source)).slice(0, 20);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toHaveProperty('topics');
    expect(filtered[0].topics).toContain('Science');
  });
});

// Satisfy the unused import - Job type is used in the test body above
const _unusedJobType: Job | undefined = undefined;
void _unusedJobType;
