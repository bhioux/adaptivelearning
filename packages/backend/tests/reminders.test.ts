import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
});

describe("reminders job processor", () => {
  it("fetches user and session, then calls sendReminderEmail", async () => {
    const mockUser = {
      email: "student@test.com",
      display_name: "Alice",
    };
    const mockSession = {
      id: "session-1",
      class_arm_id: "arm-1",
      room_id: "room-1",
      started_at: new Date("2025-01-01T10:00:00Z"),
      ended_at: null,
      class_arm: { arm_name: "Morning Class" },
    };

    // Mock prisma
    vi.doMock("../src/db/prisma", () => ({
      prisma: {
        users: {
          findUnique: vi.fn().mockResolvedValue(mockUser),
        },
        live_sessions: {
          findUnique: vi.fn().mockResolvedValue(mockSession),
        },
      },
    }));

    const sendReminderEmailMock = vi.fn().mockResolvedValue(undefined);
    vi.doMock("../src/lib/email", () => ({
      sendReminderEmail: sendReminderEmailMock,
    }));

    const { runRemindersJob } = await import("../src/jobs/reminders");
    const fakeJob = { data: { userId: "user-1", sessionId: "session-1" } } as never;

    await runRemindersJob(fakeJob);

    expect(sendReminderEmailMock).toHaveBeenCalledWith(
      "student@test.com",
      expect.objectContaining({
        name: "Alice",
        sessionTitle: "Morning Class",
      }),
    );
  });
});
