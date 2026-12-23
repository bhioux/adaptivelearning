import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost/db");
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
  vi.stubEnv("JWT_ACCESS_SECRET", "test-access-secret");
  vi.stubEnv("JWT_REFRESH_SECRET", "test-refresh-secret");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BACHS_WEBHOOK_SECRET", "bachs-wh-secret");
  vi.clearAllMocks();
  vi.resetModules();
});

// ---------------------------------------------------------------------------
// Prisma mock — module-level so vi.mock() hoisting works
// ---------------------------------------------------------------------------

vi.mock("../src/db/prisma", () => ({
  prisma: {
    invoices: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    payouts: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    tutor_work_logs: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    users: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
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

function makeInvoice(overrides: Record<string, unknown> = {}) {
  return {
    id: "inv-1",
    customer_id: "student-1",
    amount: 30,
    currency: "USD",
    status: "PENDING",
    checkout_id: null,
    created_at: new Date(),
    paid_at: null,
    ...overrides,
  };
}

function makePayout(overrides: Record<string, unknown> = {}) {
  return {
    id: "pay-1",
    tutor_id: "tutor-1",
    amount: 120,
    method: "bank_transfer",
    status: "PENDING",
    created_at: new Date(),
    issued_at: null,
    completed_at: null,
    ...overrides,
  };
}

function makeWorkLog(overrides: Record<string, unknown> = {}) {
  return {
    id: "log-1",
    tutor_id: "tutor-1",
    hours_worked: 4,
    rate_per_hour: 30,
    verified: false,
    payout_status: "PENDING",
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

/** Apply module mocks for email/notify and return them alongside fresh modules. */
async function loadBillingModules() {
  vi.doMock("../src/lib/email", () => ({
    sendEmail: vi.fn(),
    sendVerificationEmail: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    sendReminderEmail: vi.fn(),
    sendProgressReportEmail: vi.fn(),
    sendPaymentReceiptEmail: vi.fn(),
  }));
  vi.doMock("../src/lib/notify", () => ({
    notify: vi.fn(),
  }));

  const routes = await import("../src/modules/billing/routes");
  const { prisma } = await import("../src/db/prisma");
  const email = await import("../src/lib/email");
  const notifyModule = await import("../src/lib/notify");
  return { routes, prisma, email, notifyModule };
}

// ---------------------------------------------------------------------------
// POST /billing/checkout without Bachs keys
// ---------------------------------------------------------------------------

describe("POST /billing/checkout — Bachs unconfigured", () => {
  it("creates a PENDING invoice and responds with checkoutUrl null and a configuration note", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.invoices.create).mockResolvedValue(makeInvoice() as never);
    vi.mocked(prisma.invoices.update).mockResolvedValue(makeInvoice() as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/checkout", "post");

    const req = {
      body: { courseId: "course-1", amount: 30, currency: "USD" },
      user: { id: "student-1", role: "STUDENT", email: "student@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.invoices.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ customer_id: "student-1", status: "PENDING", amount: 30 }),
      }),
    );
    expect(prisma.invoices.update).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    const payload = vi.mocked(res.json).mock.calls[0][0] as { checkoutUrl: string | null; note?: string };
    expect(payload.checkoutUrl).toBeNull();
    expect(payload.note).toContain("Bachs.io checkout not configured");
    expect(next).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// POST /billing/webhooks/bachs — signature-gated payment confirmation
// ---------------------------------------------------------------------------

describe("POST /billing/webhooks/bachs — signature gate and payment confirmation", () => {
  it("marks the invoice PAID with paid_at, sends the receipt email and notifies the customer on a valid signature", async () => {
    const { routes, prisma, email, notifyModule } = await loadBillingModules();

    vi.mocked(prisma.invoices.findUnique).mockResolvedValue(makeInvoice() as never);
    vi.mocked(prisma.invoices.update).mockResolvedValue(makeInvoice({ status: "PAID", paid_at: new Date() }) as never);
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ id: "student-1", email: "student@test.com", role: "STUDENT" } as never);
    vi.mocked(prisma.notifications.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(routes.bachsWebhookRouter, "/billing/webhooks/bachs", "post");

    const rawBody = Buffer.from(JSON.stringify({ type: "payment.confirmed", reference: "inv-1" }));
    const signature = createHmac("sha256", "bachs-wh-secret").update(rawBody.toString("utf8")).digest("hex");

    const req = {
      headers: { "bachs-signature": signature },
      body: rawBody,
      ip: "203.0.113.5",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.invoices.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1" },
        data: expect.objectContaining({ status: "PAID" }),
      }),
    );
    const updateArgs = vi.mocked(prisma.invoices.update).mock.calls[0][0] as { data: { paid_at: Date } };
    expect(updateArgs.data.paid_at).toBeInstanceOf(Date);
    expect(email.sendPaymentReceiptEmail).toHaveBeenCalledWith(
      "student@test.com",
      { invoiceId: "inv-1", amount: 30, currency: "USD" },
    );
    expect(notifyModule.notify).toHaveBeenCalledWith(
      "student-1",
      { title: "Payment received", body: "Your invoice has been paid." },
    );
    expect(res.status).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a tampered signature with 400 and performs no DB writes", async () => {
    const { routes, prisma } = await loadBillingModules();

    const handler = findRouteHandler(routes.bachsWebhookRouter, "/billing/webhooks/bachs", "post");

    const rawBody = Buffer.from(JSON.stringify({ type: "payment.confirmed", reference: "inv-1" }));
    const signature = createHmac("sha256", "wrong-secret").update(rawBody.toString("utf8")).digest("hex");

    const req = {
      headers: { "bachs-signature": signature },
      body: rawBody,
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Invalid signature" });
    expect(prisma.invoices.update).not.toHaveBeenCalled();
    expect(prisma.invoices.findUnique).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// GET /billing/invoices/:id — ownership check
// ---------------------------------------------------------------------------

describe("GET /billing/invoices/:id — ownership check", () => {
  it("returns 403 via next(err) when a non-owner STUDENT reads another customer's invoice", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.invoices.findUnique).mockResolvedValue(makeInvoice({ customer_id: "student-1" }) as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/invoices/:id", "get");

    const req = {
      params: { id: "inv-1" },
      user: { id: "student-2", role: "STUDENT", email: "other@test.com" },
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// POST /billing/refunds — ADMIN refund marking
// ---------------------------------------------------------------------------

describe("POST /billing/refunds — ADMIN refund", () => {
  it("marks the invoice REFUNDED and writes an audit log when Bachs is unconfigured", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.invoices.findUnique).mockResolvedValue(makeInvoice() as never);
    vi.mocked(prisma.invoices.update).mockResolvedValue(makeInvoice({ status: "REFUNDED" }) as never);
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ id: "admin-1", email: "admin@test.com", role: "ADMIN" } as never);
    vi.mocked(prisma.audit_logs.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/refunds", "post");

    const req = {
      body: { invoiceId: "inv-1" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.invoices.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1" },
        data: expect.objectContaining({ status: "REFUNDED" }),
      }),
    );
    expect(prisma.audit_logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "billing.refund",
          entity: "invoice",
          entity_id: "inv-1",
        }),
      }),
    );
    const payload = vi.mocked(res.json).mock.calls[0][0] as { invoice: { status: string } };
    expect(payload.invoice.status).toBe("REFUNDED");
    expect(next).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// PATCH /billing/payouts/:id — ADMIN status transitions
// ---------------------------------------------------------------------------

describe("PATCH /billing/payouts/:id — status transitions", () => {
  it("rejects an invalid status with a 400 AppError via next", async () => {
    const { routes, prisma } = await loadBillingModules();

    const handler = findRouteHandler(routes.billingRouter, "/billing/payouts/:id", "patch");

    const req = {
      params: { id: "pay-1" },
      body: { status: "WOKE_UP" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(400);
    expect(prisma.payouts.findUnique).not.toHaveBeenCalled();
    expect(prisma.payouts.update).not.toHaveBeenCalled();
  });

  it("lets the requireRoles middleware reject a TUTOR caller with a 403 AppError", async () => {
    const { routes } = await loadBillingModules();

    const r = routes.billingRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
          stack: Array<{ handle: (...args: unknown[]) => unknown }>;
        };
      }>;
    };
    const layer = r.stack.find(
      (l) => l.route?.path === "/billing/payouts/:id" && l.route?.methods?.patch,
    );
    expect(layer).toBeDefined();
    const handlers = layer!.route!.stack;
    const requireRolesHandler = handlers[handlers.length - 2].handle;

    const req = { user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" } };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await requireRolesHandler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(403);
  });

  it("404s via next when the payout id is unknown", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.payouts.findUnique).mockResolvedValue(null as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/payouts/:id", "patch");

    const req = {
      params: { id: "missing" },
      body: { status: "ISSUED" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(404);
    expect(prisma.payouts.update).not.toHaveBeenCalled();
  });

  it("stamps completed_at, writes an audit row and notifies the tutor on COMPLETED", async () => {
    const { routes, prisma, notifyModule } = await loadBillingModules();

    vi.mocked(prisma.payouts.findUnique).mockResolvedValue(makePayout() as never);
    vi.mocked(prisma.payouts.update).mockResolvedValue(makePayout({ status: "COMPLETED", completed_at: new Date() }) as never);
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ id: "admin-1", email: "admin@test.com", role: "ADMIN" } as never);
    vi.mocked(prisma.audit_logs.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/payouts/:id", "patch");

    const req = {
      params: { id: "pay-1" },
      body: { status: "COMPLETED" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.payouts.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pay-1" },
        data: expect.objectContaining({ status: "COMPLETED" }),
      }),
    );
    const updateArgs = vi.mocked(prisma.payouts.update).mock.calls[0][0] as { data: { completed_at: Date } };
    expect(updateArgs.data.completed_at).toBeInstanceOf(Date);
    expect(prisma.audit_logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "billing.payout.update",
          entity: "payout",
          entity_id: "pay-1",
        }),
      }),
    );
    expect(notifyModule.notify).toHaveBeenCalledWith(
      "tutor-1",
      { title: "Payout completed", body: "Your payout has been completed." },
    );
    const payload = vi.mocked(res.json).mock.calls[0][0] as { payout: { status: string } };
    expect(payload.payout.status).toBe("COMPLETED");
    expect(next).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Work-log endpoints
// ---------------------------------------------------------------------------

describe("GET /billing/work-logs — serialized list", () => {
  it("returns the mapped array directly for the admin work-logs tab", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.tutor_work_logs.findMany).mockResolvedValue([
      makeWorkLog(),
      makeWorkLog({ id: "log-2", tutor_id: "tutor-2", verified: true, payout_status: "PROCESSED" }),
    ] as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/work-logs", "get");

    const req = { user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" } };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    const payload = vi.mocked(res.json).mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(Array.isArray(payload)).toBe(true);
    expect(payload).toHaveLength(2);
    expect(payload[0]).toMatchObject({
      id: "log-1",
      tutorId: "tutor-1",
      hoursWorked: 4,
      ratePerHour: 30,
      verified: false,
      payoutStatus: "PENDING",
    });
    expect(typeof payload[0].createdAt).toBe("string");
    expect(payload[1]).toMatchObject({ id: "log-2", verified: true, payoutStatus: "PROCESSED" });
    expect(next).not.toHaveBeenCalled();
  });
});

describe("POST /billing/work-logs — tutor log creation", () => {
  it("rejects an invalid body with a 400 AppError and performs no create", async () => {
    const { routes, prisma } = await loadBillingModules();

    const handler = findRouteHandler(routes.billingRouter, "/billing/work-logs", "post");

    const req = {
      body: { hoursWorked: -1, ratePerHour: 30 },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(400);
    expect(prisma.tutor_work_logs.create).not.toHaveBeenCalled();
  });

  it("creates a PENDING unverified log for the calling tutor and responds 201", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.tutor_work_logs.create).mockResolvedValue(makeWorkLog() as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/work-logs", "post");

    const req = {
      body: { hoursWorked: 4, ratePerHour: 30 },
      user: { id: "tutor-1", role: "TUTOR", email: "tutor@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.tutor_work_logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tutor_id: "tutor-1",
          hours_worked: 4,
          rate_per_hour: 30,
          verified: false,
          payout_status: "PENDING",
        }),
      }),
    );
    expect(res.status).toHaveBeenCalledWith(201);
    const payload = vi.mocked(res.json).mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ id: "log-1", tutorId: "tutor-1", hoursWorked: 4, ratePerHour: 30 });
    expect(next).not.toHaveBeenCalled();
  });
});

describe("PATCH /billing/work-logs/:id/verify — admin verification", () => {
  it("sets verified true, writes an audit row and notifies the tutor", async () => {
    const { routes, prisma, notifyModule } = await loadBillingModules();

    vi.mocked(prisma.tutor_work_logs.findUnique).mockResolvedValue(makeWorkLog() as never);
    vi.mocked(prisma.tutor_work_logs.update).mockResolvedValue(makeWorkLog({ verified: true }) as never);
    vi.mocked(prisma.users.findUnique).mockResolvedValue({ id: "admin-1", email: "admin@test.com", role: "ADMIN" } as never);
    vi.mocked(prisma.audit_logs.create).mockResolvedValue({} as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/work-logs/:id/verify", "patch");

    const req = {
      params: { id: "log-1" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    const next = vi.fn();

    await handler(req, res, next);

    expect(prisma.tutor_work_logs.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "log-1" },
        data: { verified: true },
      }),
    );
    expect(prisma.audit_logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "billing.worklog.verify",
          entity: "tutor_work_logs",
          entity_id: "log-1",
        }),
      }),
    );
    expect(notifyModule.notify).toHaveBeenCalledWith(
      "tutor-1",
      { title: "Work log verified", body: "Your work log has been verified." },
    );
    const payload = vi.mocked(res.json).mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ id: "log-1", verified: true });
    expect(next).not.toHaveBeenCalled();
  });

  it("404s via next when the work log id is unknown", async () => {
    const { routes, prisma } = await loadBillingModules();

    vi.mocked(prisma.tutor_work_logs.findUnique).mockResolvedValue(null as never);

    const handler = findRouteHandler(routes.billingRouter, "/billing/work-logs/:id/verify", "patch");

    const req = {
      params: { id: "missing" },
      user: { id: "admin-1", role: "ADMIN", email: "admin@test.com" },
      ip: "127.0.0.1",
    };
    const res = makeRes();
    let caughtError: unknown = null;
    const next = vi.fn((err?: unknown) => { caughtError = err; });

    await handler(req, res, next);

    expect(next).toHaveBeenCalled();
    expect((caughtError as { statusCode?: number })?.statusCode).toBe(404);
    expect(prisma.tutor_work_logs.update).not.toHaveBeenCalled();
  });
});
