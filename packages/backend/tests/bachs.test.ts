import { createHmac } from "node:crypto";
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

describe("bachs client — verifyWebhookSignature", () => {
  it("returns true for a valid HMAC-SHA256 signature", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");

    expect(verifyWebhookSignature(body, signature)).toBe(true);
  });

  it("returns false for a tampered signature", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");
    const tampered = signature.slice(0, -1) + (signature.endsWith("0") ? "1" : "0");

    expect(verifyWebhookSignature(body, tampered)).toBe(false);
  });

  it("returns false when the body was tampered with", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const signedBody = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(signedBody).digest("hex");
    const tamperedBody = JSON.stringify({ type: "payment.confirmed", reference: "inv-2" });

    expect(verifyWebhookSignature(tamperedBody, signature)).toBe(false);
  });

  it("returns false when the signature is missing", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed" });

    expect(verifyWebhookSignature(body, undefined)).toBe(false);
    expect(verifyWebhookSignature(body, "")).toBe(false);
  });

  it("returns false when BACHS_WEBHOOK_SECRET is not set", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");

    expect(verifyWebhookSignature(body, signature)).toBe(false);
  });
});

describe("bachs client — createHostedCheckout degrade", () => {
  it("reports unconfigured and resolves null when BACHS_SECRET_KEY is absent", async () => {
    vi.resetModules();

    const { isBachsConfigured, createHostedCheckout } = await import("../src/lib/bachs");
    expect(isBachsConfigured()).toBe(false);

    const result = await createHostedCheckout({
      amount: 25,
      currency: "USD",
      customerEmail: "student@test.com",
      reference: "inv-1",
      successUrl: "http://localhost:5173/billing/success?invoiceId=inv-1",
      cancelUrl: "http://localhost:5173/billing/cancel",
    });

    expect(result).toBeNull();
  });
});
