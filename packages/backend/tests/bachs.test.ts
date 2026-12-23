import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BACHS_SECRET_KEY", "");
  vi.clearAllMocks();
  vi.unstubAllGlobals();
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

  it("accepts signatures carrying a sha256= scheme prefix", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");

    expect(verifyWebhookSignature(body, `sha256=${signature}`)).toBe(true);
  });

  it("accepts signatures carrying a v1= scheme prefix or a comma-separated scheme list", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");

    expect(verifyWebhookSignature(body, `v1=${signature}`)).toBe(true);
    expect(verifyWebhookSignature(body, `t=ignored,v1=${signature}`)).toBe(true);
    expect(verifyWebhookSignature(body, `sha256=deadbeef,v1=${signature}`)).toBe(true);
  });

  it("rejects a prefixed but tampered signature", async () => {
    vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
    vi.resetModules();

    const { verifyWebhookSignature } = await import("../src/lib/bachs");
    const body = JSON.stringify({ type: "payment.confirmed", reference: "inv-1" });
    const signature = createHmac("sha256", "bachs-wh-secret").update(body).digest("hex");
    const tampered = signature.slice(0, -1) + (signature.endsWith("0") ? "1" : "0");

    expect(verifyWebhookSignature(body, `sha256=${tampered}`)).toBe(false);
    expect(verifyWebhookSignature(body, `v1=${tampered}`)).toBe(false);
  });
});

describe("bachs client — refundPayment outcomes", () => {
  it("reports unconfigured when BACHS_SECRET_KEY is absent", async () => {
    vi.resetModules();

    const { refundPayment } = await import("../src/lib/bachs");

    const outcome = await refundPayment({ reference: "inv-1" });

    expect(outcome).toEqual({ outcome: "unconfigured" });
  });

  it("reports failed on a non-2xx provider response", async () => {
    vi.stubEnv("BACHS_SECRET_KEY", "bachs-secret");
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));

    const { refundPayment } = await import("../src/lib/bachs");

    const outcome = await refundPayment({ reference: "inv-1" });

    expect(outcome).toEqual({ outcome: "failed" });
    vi.unstubAllGlobals();
  });

  it("reports confirmed with refunded true only on an explicit provider signal", async () => {
    vi.stubEnv("BACHS_SECRET_KEY", "bachs-secret");
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ refunded: true }) }));

    const { refundPayment } = await import("../src/lib/bachs");

    expect(await refundPayment({ reference: "inv-1" })).toEqual({ outcome: "confirmed", refunded: true });
    vi.unstubAllGlobals();
  });

  it("reports confirmed with refunded false when the provider gives no explicit refund signal", async () => {
    vi.stubEnv("BACHS_SECRET_KEY", "bachs-secret");
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }));

    const { refundPayment } = await import("../src/lib/bachs");

    expect(await refundPayment({ reference: "inv-1" })).toEqual({ outcome: "confirmed", refunded: false });
    vi.unstubAllGlobals();
  });

  it("treats a refund-named provider status as an explicit confirmation", async () => {
    vi.stubEnv("BACHS_SECRET_KEY", "bachs-secret");
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "refund_succeeded" }) }));

    const { refundPayment } = await import("../src/lib/bachs");

    expect(await refundPayment({ reference: "inv-1" })).toEqual({ outcome: "confirmed", refunded: true });
    vi.unstubAllGlobals();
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
