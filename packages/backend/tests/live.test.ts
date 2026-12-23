import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
});

describe("live join tokens", () => {
  it("mints an opaque token when no provider is configured", async () => {
    vi.stubEnv("LIVE_PROVIDER", "none");
    vi.resetModules();
    const { mintLiveToken } = await import("../src/lib/live");

    const join = mintLiveToken({ roomId: "room-1", userId: "u1", role: "STUDENT" });
    expect(join.provider).toBe("none");
    expect(join.token).toMatch(/^[0-9a-f]{48}\.[A-Za-z0-9_-]{8}$/);
    expect(join.url).toBeNull();
  });

  it("mints a verifiable Daily JWT", async () => {
    vi.stubEnv("LIVE_PROVIDER", "daily");
    vi.stubEnv("DAILY_API_KEY", "daily-secret");
    vi.resetModules();
    const { mintLiveToken } = await import("../src/lib/live");

    const join = mintLiveToken({ roomId: "room-9", userId: "u2", role: "TUTOR", ttlSeconds: 120 });
    expect(join.provider).toBe("daily");
    const payload = jwt.verify(join.token, "daily-secret") as { room: string; sub: string };
    expect(payload.room).toBe("room-9");
    expect(payload.sub).toBe("u2");
  });

  it("mints a public Jitsi room URL with no token", async () => {
    vi.stubEnv("LIVE_PROVIDER", "jitsi");
    vi.stubEnv("JITSI_DOMAIN", "meet.example.com");
    vi.stubEnv("JITSI_SECRET", "");
    vi.resetModules();
    const { mintLiveToken } = await import("../src/lib/live");

    const join = mintLiveToken({ roomId: "Room 42!", userId: "u3", role: "STUDENT" });
    expect(join.provider).toBe("jitsi");
    expect(join.url).toBe("https://meet.example.com/room-42-");
    expect(join.token).toBe("");
  });

  it("signs a Jitsi JWT for self-hosted auth", async () => {
    vi.stubEnv("LIVE_PROVIDER", "jitsi");
    vi.stubEnv("JITSI_DOMAIN", "meet.example.com");
    vi.stubEnv("JITSI_APP_ID", "app-id");
    vi.stubEnv("JITSI_SECRET", "jitsi-secret");
    vi.resetModules();
    const { mintLiveToken } = await import("../src/lib/live");

    const join = mintLiveToken({ roomId: "room-9", userId: "u4", role: "TUTOR", ttlSeconds: 120 });
    expect(join.provider).toBe("jitsi");
    expect(join.token).not.toBe("");
    const payload = jwt.verify(join.token, "jitsi-secret") as { room: string; moderator: boolean; iss: string };
    expect(payload.room).toBe("room-9");
    expect(payload.moderator).toBe(true);
    expect(payload.iss).toBe("app-id");
  });
});

// ---------------------------------------------------------------------------
// Prisma mock — declared at module level so vi.mock() hoisting works
// ---------------------------------------------------------------------------
vi.mock("../src/db/prisma", () => {
  return {
    prisma: {
      live_sessions: {
        findUnique: vi.fn(),
      },
      live_chat_messages: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      parent_sneak_peek_logs: {
        findFirst: vi.fn(),
      },
    },
  };
});

// ---------------------------------------------------------------------------
// Helpers for route handler extraction and fake request/response
// ---------------------------------------------------------------------------

/** Pull the last (business-logic) handler from a named route in the router stack. */
function findRouteHandler(router: any, path: string, method: string): Function {
  const layer = router.stack.find(
    (l: any) => l.route?.path === path && l.route?.methods?.[method.toLowerCase()]
  );
  if (!layer) throw new Error(`Route ${method} ${path} not found`);
  // Last item in the route's stack is the actual business handler (after requireRoles)
  const handlers: any[] = layer.route.stack;
  return handlers[handlers.length - 1].handle;
}

function makeRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

// ---------------------------------------------------------------------------
// Chat message validation tests
// ---------------------------------------------------------------------------

describe("live chat message validation", () => {
  it("rejects messages exceeding 1000 characters", async () => {
    const { liveRouter } = await import("../src/modules/live/routes");
    const handler = findRouteHandler(liveRouter, "/live/sessions/:id/messages", "post");

    const req: any = {
      params: { id: "session-1" },
      body: { message: "a".repeat(1001) },
      user: { id: "user-1", role: "STUDENT" },
    };
    const res = makeRes();
    let caughtError: any = null;
    const next = vi.fn((err?: any) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(caughtError).toBeDefined();
    expect(caughtError.statusCode).toBe(400);
  });

  it("rejects messages to ended sessions", async () => {
    const { prisma } = await import("../src/db/prisma");
    vi.mocked(prisma.live_sessions.findUnique).mockResolvedValue({
      id: "session-1",
      class_arm_id: "arm-1",
      room_id: "room-1",
      started_at: new Date(),
      ended_at: new Date(),
    } as any);

    const { liveRouter } = await import("../src/modules/live/routes");
    const handler = findRouteHandler(liveRouter, "/live/sessions/:id/messages", "post");

    const req: any = {
      params: { id: "session-1" },
      body: { message: "Hello" },
      user: { id: "user-1", role: "STUDENT" },
    };
    const res = makeRes();
    let caughtError: any = null;
    const next = vi.fn((err?: any) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(caughtError).toBeDefined();
    expect(caughtError.statusCode).toBe(400);
    expect(caughtError.message).toContain("ended");
  });
});

// ---------------------------------------------------------------------------
// Sneak-peek status tests
// ---------------------------------------------------------------------------

describe("sneak-peek status endpoint", () => {
  it("returns inactive status when no log exists", async () => {
    const { prisma } = await import("../src/db/prisma");
    vi.mocked(prisma.parent_sneak_peek_logs.findFirst).mockResolvedValue(null);

    const { liveRouter } = await import("../src/modules/live/routes");
    const handler = findRouteHandler(
      liveRouter,
      "/parents/sneak_peek/sessions/:sessionId/status",
      "get"
    );

    const req: any = {
      params: { sessionId: "session-1" },
      user: { id: "parent-1", role: "PARENT" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      active: false,
      remainingSeconds: 0,
      accessedAt: null,
      durationSeconds: null,
    });
  });

  it("returns active status when log exists and within TTL", async () => {
    const { prisma } = await import("../src/db/prisma");
    const accessedAt = new Date(Date.now() - 30_000); // 30 s ago
    vi.mocked(prisma.parent_sneak_peek_logs.findFirst).mockResolvedValue({
      id: "log-1",
      parent_id: "parent-1",
      session_id: "session-1",
      accessed_at: accessedAt,
      duration_seconds: 60, // expires in ~30 s
    } as any);

    const { liveRouter } = await import("../src/modules/live/routes");
    const handler = findRouteHandler(
      liveRouter,
      "/parents/sneak_peek/sessions/:sessionId/status",
      "get"
    );

    const req: any = {
      params: { sessionId: "session-1" },
      user: { id: "parent-1", role: "PARENT" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(res.json).toHaveBeenCalled();
    const response = res.json.mock.calls[0][0];
    expect(response.active).toBe(true);
    expect(response.remainingSeconds).toBeGreaterThan(0);
    expect(response.accessedAt).toBe(accessedAt.toISOString());
    expect(response.durationSeconds).toBe(60);
  });

  it("returns inactive status when log exists but expired", async () => {
    const { prisma } = await import("../src/db/prisma");
    const accessedAt = new Date(Date.now() - 120_000); // 120 s ago
    vi.mocked(prisma.parent_sneak_peek_logs.findFirst).mockResolvedValue({
      id: "log-1",
      parent_id: "parent-1",
      session_id: "session-1",
      accessed_at: accessedAt,
      duration_seconds: 60, // expired 60 s ago
    } as any);

    const { liveRouter } = await import("../src/modules/live/routes");
    const handler = findRouteHandler(
      liveRouter,
      "/parents/sneak_peek/sessions/:sessionId/status",
      "get"
    );

    const req: any = {
      params: { sessionId: "session-1" },
      user: { id: "parent-1", role: "PARENT" },
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      active: false,
      remainingSeconds: 0,
      accessedAt: accessedAt.toISOString(),
      durationSeconds: 60,
    });
  });
});
