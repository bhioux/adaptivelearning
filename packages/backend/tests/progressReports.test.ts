import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("NODE_ENV", "test");
  vi.resetModules();
});

describe("progress report aggregation", () => {
  it("calculates correct count and avgScore from submissions", async () => {
    const mockUser = { email: "student@test.com", display_name: "Bob" };
    const mockSubmissions = [
      { score: 80, lesson_id: "lesson-1" },
      { score: 90, lesson_id: "lesson-2" },
      { score: 70, lesson_id: "lesson-1" },
    ];

    let capturedEmail: string | null = null;
    let capturedParams: { name: string; reportHtml: string } | null = null;

    vi.doMock("../src/db/prisma", () => ({
      prisma: {
        users: {
          findUnique: vi.fn().mockResolvedValue(mockUser),
        },
        submissions: {
          findMany: vi.fn().mockResolvedValue(mockSubmissions),
        },
        parent_student_map: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      },
    }));

    vi.doMock("../src/lib/email", () => ({
      sendProgressReportEmail: vi.fn().mockImplementation(async (email: string, params: { name: string; reportHtml: string }) => {
        capturedEmail = email;
        capturedParams = params;
      }),
    }));

    const { runProgressReportsJob } = await import("../src/jobs/progressReports");
    const fakeJob = { data: { userId: "user-1" } } as never;

    await runProgressReportsJob(fakeJob);

    expect(capturedEmail).toBe("student@test.com");
    expect(capturedParams).not.toBeNull();
    // 3 submissions
    expect(capturedParams!.reportHtml).toContain("3");
    // avg = (80+90+70)/3 = 80.0
    expect(capturedParams!.reportHtml).toContain("80.0");
    // 2 unique lessons
    expect(capturedParams!.reportHtml).toContain("2");
  });
});
