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