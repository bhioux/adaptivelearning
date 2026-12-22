import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
});

describe("video playback signing", () => {
  it("signs a Bunny playback URL", async () => {
    vi.stubEnv("VIDEO_PROVIDER", "bunny");
    vi.stubEnv("BUNNY_LIBRARY_ID", "lib-123");
    vi.stubEnv("BUNNY_API_KEY", "bunny-key");
    vi.resetModules();
    const { signPlaybackUrl } = await import("../src/lib/video");

    const playback = signPlaybackUrl("video-abc", 60);
    expect(playback.provider).toBe("bunny");
    expect(playback.url).toContain("iframe.mediadelivery.net/embed/lib-123/video-abc");
    expect(playback.url).toContain("token=");
    expect(new Date(playback.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("falls back to the stored URL when no provider is configured", async () => {
    vi.stubEnv("VIDEO_PROVIDER", "none");
    vi.resetModules();
    const { signPlaybackUrl } = await import("../src/lib/video");

    const playback = signPlaybackUrl("https://cdn.example.com/lesson.mp4");
    expect(playback.provider).toBe("none");
    expect(playback.url).toBe("https://cdn.example.com/lesson.mp4");
  });
});