import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.resetModules();
});

describe("email templates", () => {
  it("sendVerificationEmail includes the verifyUrl in the HTML", async () => {
    // Force production mode so sendEmail actually calls Resend
    vi.stubEnv("NODE_ENV", "production");

    const sent: Array<{ to: string; subject: string; html: string }> = [];

    vi.doMock("resend", () => ({
      Resend: vi.fn().mockImplementation(() => ({
        emails: {
          send: vi.fn().mockImplementation(async (params: { to: string; subject: string; html: string }) => {
            sent.push(params);
            return { data: { id: "mock-id" }, error: null };
          }),
        },
      })),
    }));

    const { sendVerificationEmail } = await import("../src/lib/email");
    const url = "http://localhost:5173/verify-email?token=abc123";
    await sendVerificationEmail("user@test.com", url);

    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain(url);
    expect(sent[0].to).toBe("user@test.com");
  });

  it("sendPasswordResetEmail includes the resetUrl in the HTML", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const sent: Array<{ to: string; subject: string; html: string }> = [];

    vi.doMock("resend", () => ({
      Resend: vi.fn().mockImplementation(() => ({
        emails: {
          send: vi.fn().mockImplementation(async (params: { to: string; subject: string; html: string }) => {
            sent.push(params);
            return { data: { id: "mock-id" }, error: null };
          }),
        },
      })),
    }));

    const { sendPasswordResetEmail } = await import("../src/lib/email");
    const url = "http://localhost:5173/reset-password?token=xyz789";
    await sendPasswordResetEmail("user@test.com", url);

    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain(url);
    expect(sent[0].to).toBe("user@test.com");
  });

  it("sendPaymentReceiptEmail includes the invoice details in the HTML", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const sent: Array<{ to: string; subject: string; html: string }> = [];

    vi.doMock("resend", () => ({
      Resend: vi.fn().mockImplementation(() => ({
        emails: {
          send: vi.fn().mockImplementation(async (params: { to: string; subject: string; html: string }) => {
            sent.push(params);
            return { data: { id: "mock-id" }, error: null };
          }),
        },
      })),
    }));

    const { sendPaymentReceiptEmail } = await import("../src/lib/email");
    await sendPaymentReceiptEmail("payer@test.com", { invoiceId: "inv-123", amount: 49.5, currency: "USD" });

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("payer@test.com");
    expect(sent[0].html).toContain("inv-123");
    expect(sent[0].html).toContain("49.5 USD");
  });
});
