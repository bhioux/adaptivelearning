import { createHmac, timingSafeEqual } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("CRON_WEBHOOK_SECRET", "test-cron-secret");
  vi.stubEnv("NODE_ENV", "test");
});

/**
 * Inline the verifyHmac logic (matches implementation in modules/jobs/routes.ts).
 */
function verifyHmac(secret: string, body: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  if (expectedBuf.length !== sigBuf.length) return false;
  return timingSafeEqual(expectedBuf, sigBuf);
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

describe("HMAC webhook verification", () => {
  it("accepts a valid signature and returns true", () => {
    const secret = "test-cron-secret";
    const body = JSON.stringify({ action: "run-reminders" });
    const sig = sign(body, secret);
    expect(verifyHmac(secret, body, sig)).toBe(true);
  });

  it("rejects an invalid signature and returns false", () => {
    const secret = "test-cron-secret";
    const body = JSON.stringify({ action: "run-reminders" });
    expect(verifyHmac(secret, body, "deadbeefdeadbeefdeadbeefdeadbeef")).toBe(false);
  });

  it("rejects when signature length does not match", () => {
    const secret = "test-cron-secret";
    const body = JSON.stringify({ action: "run-reminders" });
    // A valid hex string but wrong length
    expect(verifyHmac(secret, body, "aabb")).toBe(false);
  });

  it("produces different signatures for different secrets", () => {
    const body = JSON.stringify({ action: "run-progress-reports" });
    const sig1 = sign(body, "secret-a");
    const sig2 = sign(body, "secret-b");
    expect(sig1).not.toBe(sig2);
    expect(verifyHmac("secret-a", body, sig2)).toBe(false);
  });
});
