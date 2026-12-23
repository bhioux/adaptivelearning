import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("NODE_ENV", "test");
  vi.clearAllMocks();
  vi.resetModules();
});

// ---------------------------------------------------------------------------
// Prisma mock — module-level so vi.mock() hoisting works
// ---------------------------------------------------------------------------

vi.mock("../src/db/prisma", () => ({
  prisma: {
    submissions: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    lesson_progress: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    courses: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    scorm_xapi_records: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    users: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    class_enrollments: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    notifications: {
      create: vi.fn(),
    },
    audit_logs: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRes() {
  const res: Record<string, unknown> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as unknown as { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
}

type RouterLike = {
  stack: Array<{
    route?: {
      path: string;
      methods: Record<string, boolean>;
      stack: Array<{ handle: (...args: unknown[]) => unknown }>;
    };
  }>;
};

function findLayer(router: unknown, path: string, method: string) {
  const r = router as RouterLike;
  const layer = r.stack.find(
    (l) => l.route?.path === path && l.route?.methods?.[method.toLowerCase()],
  );
  if (!layer?.route) throw new Error(`Route ${method} ${path} not found`);
  return layer.route;
}

function findRouteHandler(router: unknown, path: string, method: string): (...args: unknown[]) => Promise<unknown> {
  const handlers = findLayer(router, path, method).stack;
  return handlers[handlers.length - 1].handle as (...args: unknown[]) => Promise<unknown>;
}

function findRequireRolesHandler(router: unknown, path: string, method: string): (...args: unknown[]) => unknown {
  const handlers = findLayer(router, path, method).stack;
  return handlers[handlers.length - 2].handle as (...args: unknown[]) => unknown;
}

function makeSubmission(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub-1",
    lesson_id: "lesson-1",
    student_id: "student-1",
    answers: [],
    score: 85,
    status: "GRADED",
    feedback: null,
    difficulty_intended: null,
    submitted_at: new Date("2024-05-01T10:00:00Z"),
    graded_at: new Date("2024-05-01T10:05:00Z"),
    student: { email: "student@test.com" },
    ...overrides,
  };
}

function makeCourseTree() {
  return {
    id: "course-1",
    title: "Intro Physics",
    slug: "intro-physics",
    description: "Physics foundations",
    level: "beginner",
    parent_course_id: null,
    is_published: true,
    created_at: new Date("2024-01-01T00:00:00Z"),
    updated_at: new Date("2024-02-01T00:00:00Z"),
    modules: [
      {
        id: "mod-1",
        course_id: "course-1",
        title: "Mechanics",
        order: 1,
        content_url: null,
        video_url: null,
        created_at: new Date("2024-01-02T00:00:00Z"),
        updated_at: new Date("2024-01-02T00:00:00Z"),
        lessons: [
          {
            id: "lesson-1",
            module_id: "mod-1",
            title: "Newton's laws",
            order: 1,
            content: { kind: "text" },
            duration_seconds: 600,
            created_at: new Date("2024-01-03T00:00:00Z"),
            updated_at: new Date("2024-01-03T00:00:00Z"),
            assessments: [
              {
                id: "assess-1",
                lesson_id: "lesson-1",
                type: "quiz",
                config: { questions: 2 },
                max_score: 100,
                created_at: new Date("2024-01-04T00:00:00Z"),
                updated_at: new Date("2024-01-04T00:00:00Z"),
                items: [
                  {
                    id: "item-1",
                    assessment_id: "assess-1",
                    question: { text: "F = ?" },
                    options: ["ma", "mv"],
                    correct_answer: ["ma"],
                    points: 10,
                    difficulty: 2,
                    explanation: "Second law.",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// GET /export/grades/:studentId
// ---------------------------------------------------------------------------

describe("GET /export/grades/:studentId — xAPI-style statements", () => {
  it("maps submissions to statements with actor email, verb 'scored' and lesson object URIs", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.submissions.findMany).mockResolvedValue([
      makeSubmission(),
      makeSubmission({ id: "sub-2", lesson_id: "lesson-2", score: null, submitted_at: null, student: { email: "student@test.com" } }),
    ] as never);
    vi.mocked(prisma.class_enrollments.findFirst).mockResolvedValue({ id: "enr-1", class_id: "class-1", user_id: "student-1" } as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/grades/:studentId", "get");

    const req = {
      params: { studentId: "student-1" },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.submissions.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { student_id: "student-1" } }),
    );
    expect(res.json).toHaveBeenCalled();
    const payload = vi.mocked(res.json).mock.calls[0][0] as { statements: Array<{ actor: string; verb: string; object: string; result: { score: number | null; submittedAt: string | null } }> };
    expect(payload.statements).toHaveLength(2);
    expect(payload.statements[0]).toEqual({
      actor: "student@test.com",
      verb: "scored",
      object: "/lessons/lesson-1",
      result: { score: 85, submittedAt: "2024-05-01T10:00:00.000Z" },
    });
    expect(payload.statements[1]).toEqual({
      actor: "student@test.com",
      verb: "scored",
      object: "/lessons/lesson-2",
      result: { score: null, submittedAt: null },
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("returns a 403 AppError via next when a STUDENT requests another student's export", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    const handler = findRouteHandler(mod.interopRouter, "/export/grades/:studentId", "get");

    const req = {
      params: { studentId: "student-2" },
      user: { id: "student-1", role: "STUDENT", email: "student@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
    expect(prisma.submissions.findMany).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  it("returns a 403 AppError via next when a TUTOR has no teaching relation to the student", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.class_enrollments.findFirst).mockResolvedValue(null as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/grades/:studentId", "get");

    const req = {
      params: { studentId: "student-9" },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(prisma.class_enrollments.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          user_id: "student-9",
          class: { class_arms: { some: { assigned_tutor_id: "tutor-1" } } },
        }),
      }),
    );
    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
    expect(prisma.submissions.findMany).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// GET /export/scorm/:studentId
// ---------------------------------------------------------------------------

describe("GET /export/scorm/:studentId — SCORM record rows", () => {
  it("derives completion from lesson_progress existence per lesson", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.submissions.findMany).mockResolvedValue([
      makeSubmission({ id: "sub-1", lesson_id: "lesson-1", student: undefined }),
      makeSubmission({ id: "sub-2", lesson_id: "lesson-2", student: undefined }),
    ] as never);
    vi.mocked(prisma.lesson_progress.findMany).mockResolvedValue([
      { id: "prog-1", user_id: "student-1", lesson_id: "lesson-1", completed_at: new Date(), seconds_spent: 60 },
    ] as never);
    vi.mocked(prisma.class_enrollments.findFirst).mockResolvedValue({ id: "enr-1", class_id: "class-1", user_id: "student-1" } as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/scorm/:studentId", "get");

    const req = {
      params: { studentId: "student-1" },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.lesson_progress.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id: "student-1" } }),
    );
    const payload = vi.mocked(res.json).mock.calls[0][0] as { records: Array<{ studentId: string; lessonId: string; score: number | null; completion: string }> };
    expect(payload.records).toHaveLength(2);
    expect(payload.records[0]).toEqual({ studentId: "student-1", lessonId: "lesson-1", score: 85, completion: "completed" });
    expect(payload.records[1]).toEqual({ studentId: "student-1", lessonId: "lesson-2", score: 85, completion: "incomplete" });
    expect(next).not.toHaveBeenCalled();
  });

  it("returns a 403 AppError via next when a STUDENT requests another student's export", async () => {
    const mod = await import("../src/modules/interop/routes");

    const handler = findRouteHandler(mod.interopRouter, "/export/scorm/:studentId", "get");

    const req = {
      params: { studentId: "student-2" },
      user: { id: "student-1", role: "STUDENT", email: "student@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
    expect(res.json).not.toHaveBeenCalled();
  });

  it("returns a 403 AppError via next when a TUTOR has no teaching relation to the student", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.class_enrollments.findFirst).mockResolvedValue(null as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/scorm/:studentId", "get");

    const req = {
      params: { studentId: "student-9" },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
    expect(prisma.submissions.findMany).not.toHaveBeenCalled();
    expect(prisma.lesson_progress.findMany).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// GET /export/courses/:id — ADMIN authoring export
// ---------------------------------------------------------------------------

describe("GET /export/courses/:id — ADMIN course JSON export", () => {
  it("returns the nested course tree with item correctAnswer present", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.courses.findUnique).mockResolvedValue(makeCourseTree() as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/courses/:id", "get");

    const req = {
      params: { id: "course-1" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.courses.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "course-1" } }),
    );
    const payload = vi.mocked(res.json).mock.calls[0][0] as {
      id: string;
      title: string;
      isPublished: boolean;
      modules: Array<{
        id: string;
        courseId: string;
        lessons: Array<{
          id: string;
          assessments: Array<{
            id: string;
            items: Array<{ id: string; correctAnswer: unknown; assessmentId: string }>;
          }>;
        }>;
      }>;
    };
    expect(payload.id).toBe("course-1");
    expect(payload.title).toBe("Intro Physics");
    expect(payload.isPublished).toBe(true);
    expect(payload.modules).toHaveLength(1);
    expect(payload.modules[0].courseId).toBe("course-1");
    const lesson = payload.modules[0].lessons[0];
    expect(lesson.id).toBe("lesson-1");
    const assessment = lesson.assessments[0];
    expect(assessment.id).toBe("assess-1");
    const item = assessment.items[0];
    expect(item.id).toBe("item-1");
    expect(item.assessmentId).toBe("assess-1");
    expect(item.correctAnswer).toEqual(["ma"]);
    expect(next).not.toHaveBeenCalled();
  });

  it("404s via next when the course id is unknown", async () => {
    const mod = await import("../src/modules/interop/routes");
    const { prisma } = await import("../src/db/prisma");

    vi.mocked(prisma.courses.findUnique).mockResolvedValue(null as never);

    const handler = findRouteHandler(mod.interopRouter, "/export/courses/:id", "get");

    const req = {
      params: { id: "missing" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(404);
    expect(res.json).not.toHaveBeenCalled();
  });

  it("lets the requireRoles middleware reject a TUTOR caller with a 403 AppError", async () => {
    const mod = await import("../src/modules/interop/routes");

    const requireRolesHandler = findRequireRolesHandler(mod.interopRouter, "/export/courses/:id", "get");

    const req = { user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" } };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await requireRolesHandler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
  });
});
