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
    tutor_applications: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    users: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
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

function findRouteHandler(router: unknown, path: string, method: string): (...args: unknown[]) => Promise<unknown> {
  const r = router as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (...args: unknown[]) => unknown }> } }> };
  const layer = r.stack.find(
    (l) => l.route?.path === path && l.route?.methods?.[method.toLowerCase()],
  );
  if (!layer?.route) throw new Error(`Route ${method} ${path} not found`);
  const handlers = layer.route.stack;
  return handlers[handlers.length - 1].handle as (...args: unknown[]) => Promise<unknown>;
}

// ---------------------------------------------------------------------------
// 1. Template summary generation
// ---------------------------------------------------------------------------

describe("tutor application — template summary", () => {
  it("returns expected template string when FREE_LLM_API_KEY is not set", async () => {
    vi.stubEnv("FREE_LLM_API_KEY", "");
    vi.resetModules();

    // Re-import the module after clearing env
    const mod = await import("../src/modules/tutor/routes");

    // Extract the generateAiSummary function indirectly via POST /tutor/apply handler
    const { prisma } = await import("../src/db/prisma");
    const mockApp = {
      id: "app-1",
      user_id: "user-1",
      resume_url: null,
      subjects: ["Mathematics"],
      availability: { days: ["Mon"], hours: "9am-5pm" },
      experience_years: 3,
      parsed_skills: null,
      ai_summary: null,
      status: "pending",
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    };

    vi.mocked(prisma.tutor_applications.upsert).mockResolvedValue(mockApp as never);
    vi.mocked(prisma.users.findMany).mockResolvedValue([]);
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.notifications.create).mockResolvedValue({} as never);
    vi.mocked(prisma.audit_logs.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(mod.tutorRouter, "/tutor/apply", "post");

    const req = {
      body: {
        subjects: ["Mathematics"],
        availabilityDays: ["Mon"],
        availabilityHours: "9am-5pm",
        experienceYears: 3,
      },
      user: { id: "user-1", role: "TUTOR", email: "tutor@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    // Verify upsert was called with the template summary
    expect(prisma.tutor_applications.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          ai_summary: "Tutor with 3 years experience in Mathematics. Available Mon.",
        }),
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// 2. Tutor application upsert is called with correct data
// ---------------------------------------------------------------------------

describe("tutor application — upsert called correctly", () => {
  it("calls prisma.tutor_applications.upsert with the correct where and data", async () => {
    vi.stubEnv("FREE_LLM_API_KEY", "");
    vi.resetModules();

    const mod = await import("../src/modules/tutor/routes");
    const { prisma } = await import("../src/db/prisma");

    const mockApp = {
      id: "app-2",
      user_id: "user-2",
      resume_url: "https://example.com/resume.pdf",
      subjects: ["Science", "History"],
      availability: { days: ["Tue", "Wed"], hours: "10am-3pm" },
      experience_years: 5,
      parsed_skills: null,
      ai_summary: "Tutor with 5 years experience in Science, History. Available Tue, Wed.",
      status: "pending",
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    };

    vi.mocked(prisma.tutor_applications.upsert).mockResolvedValue(mockApp as never);
    vi.mocked(prisma.users.findMany).mockResolvedValue([]);
    vi.mocked(prisma.users.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.notifications.create).mockResolvedValue({} as never);
    vi.mocked(prisma.audit_logs.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(mod.tutorRouter, "/tutor/apply", "post");

    const req = {
      body: {
        resumeUrl: "https://example.com/resume.pdf",
        subjects: ["Science", "History"],
        availabilityDays: ["Tue", "Wed"],
        availabilityHours: "10am-3pm",
        experienceYears: 5,
      },
      user: { id: "user-2", role: "TUTOR", email: "tutor2@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.tutor_applications.upsert).toHaveBeenCalled();
    const callArgs = vi.mocked(prisma.tutor_applications.upsert).mock.calls[vi.mocked(prisma.tutor_applications.upsert).mock.calls.length - 1][0];
    expect(callArgs.where).toEqual({ user_id: "user-2" });
    expect(callArgs.create.resume_url).toBe("https://example.com/resume.pdf");
    expect(callArgs.create.experience_years).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// 3. GET /tutor/applications requires ADMIN (returns 403 for TUTOR)
// ---------------------------------------------------------------------------

describe("GET /tutor/applications — requires ADMIN role", () => {
  it("returns 403 when called by a TUTOR", async () => {
    vi.resetModules();
    const mod = await import("../src/modules/tutor/routes");

    // The requireRoles middleware is second in the route stack; find it
    const r = mod.tutorRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
          stack: Array<{ handle: (...args: unknown[]) => unknown }>;
        };
      }>;
    };
    const layer = r.stack.find(
      (l) => l.route?.path === "/tutor/applications" && l.route?.methods?.get,
    );
    expect(layer).toBeDefined();

    // requireRoles is the middleware before the last handler
    const handlers = layer!.route!.stack;
    const requireRolesHandler = handlers[handlers.length - 2].handle;

    const req = {
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await requireRolesHandler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// 4. PATCH /tutor/applications/:id requires ADMIN (returns 403 for TUTOR)
// ---------------------------------------------------------------------------

describe("PATCH /tutor/applications/:id — requires ADMIN role", () => {
  it("returns 403 when called by a TUTOR", async () => {
    vi.resetModules();
    const mod = await import("../src/modules/tutor/routes");

    const r = mod.tutorRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
          stack: Array<{ handle: (...args: unknown[]) => unknown }>;
        };
      }>;
    };
    const layer = r.stack.find(
      (l) => l.route?.path === "/tutor/applications/:id" && l.route?.methods?.patch,
    );
    expect(layer).toBeDefined();

    const handlers = layer!.route!.stack;
    const requireRolesHandler = handlers[handlers.length - 2].handle;

    const req = {
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await requireRolesHandler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// 5. GET /proctoring/sessions RBAC — TUTOR with no arms gets [], STUDENT gets 403
// ---------------------------------------------------------------------------

describe("GET /proctoring/sessions — RBAC", () => {
  it("returns 200 with an empty array when TUTOR has no enrolled arms", async () => {
    vi.resetModules();

    vi.mock("../src/db/prisma", () => ({
      prisma: {
        tutor_applications: {
          upsert: vi.fn(),
          findUnique: vi.fn(),
          findMany: vi.fn(),
          count: vi.fn(),
          update: vi.fn(),
        },
        users: { findMany: vi.fn(), findUnique: vi.fn() },
        notifications: { create: vi.fn() },
        audit_logs: { create: vi.fn() },
        class_arms: { findMany: vi.fn().mockResolvedValue([]) },
        class_enrollments: { findMany: vi.fn().mockResolvedValue([]) },
        proctoring_sessions: { findMany: vi.fn().mockResolvedValue([]) },
        $transaction: vi.fn(),
      },
    }));

    const mod = await import("../src/modules/proctoring/routes");
    const { prisma } = await import("../src/db/prisma");

    // Ensure class_arms returns empty so the handler short-circuits to []
    vi.mocked(prisma.class_arms.findMany).mockResolvedValue([]);

    const r = mod.proctoringRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
          stack: Array<{ handle: (...args: unknown[]) => unknown }>;
        };
      }>;
    };
    const layer = r.stack.find(
      (l) => l.route?.path === "/proctoring/sessions" && l.route?.methods?.get,
    );
    expect(layer).toBeDefined();
    const handler = layer!.route!.stack[layer!.route!.stack.length - 1].handle;

    const req = {
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
      query: {},
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(res.json).toHaveBeenCalledWith({ sessions: [], total: 0, limit: 50, offset: 0 });
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 when called by a STUDENT", async () => {
    vi.resetModules();
    const mod = await import("../src/modules/proctoring/routes");

    const r = mod.proctoringRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
          stack: Array<{ handle: (...args: unknown[]) => unknown }>;
        };
      }>;
    };
    const layer = r.stack.find(
      (l) => l.route?.path === "/proctoring/sessions" && l.route?.methods?.get,
    );
    expect(layer).toBeDefined();

    // requireRoles is the second-to-last handler in the route stack
    const handlers = layer!.route!.stack;
    const requireRolesHandler = handlers[handlers.length - 2].handle;

    const req = { user: { id: "student-1", role: "STUDENT", email: "s@test.com" } };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await requireRolesHandler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
  });
});
