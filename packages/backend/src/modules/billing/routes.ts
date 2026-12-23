import express, { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { logger } from "../../lib/logger";
import { prisma } from "../../db/prisma";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { AppError, badRequest, forbidden, notFound, unprocessable } from "../../errors/AppError";
import { logAudit } from "../../lib/audit";
import { notify } from "../../lib/notify";
import { sendPaymentReceiptEmail } from "../../lib/email";
import { isBachsConfigured, createHostedCheckout, refundPayment, verifyWebhookSignature } from "../../lib/bachs";
import { calculateDuePayouts } from "./payouts";

export const billingRouter: Router = Router();
billingRouter.use(sessionAuth);

const serializePayout = (p: { id: string; tutor_id: string; amount: number; method: string; status: string; created_at: Date; issued_at: Date | null; completed_at: Date | null }) => ({
  id: p.id,
  tutorId: p.tutor_id,
  amount: p.amount,
  method: p.method,
  status: p.status,
  createdAt: p.created_at.toISOString(),
  issuedAt: p.issued_at ? p.issued_at.toISOString() : null,
  completedAt: p.completed_at ? p.completed_at.toISOString() : null,
});

const serializeWorkLog = (l: { id: string; tutor_id: string; hours_worked: number; rate_per_hour: number; verified: boolean; payout_status: string; created_at: Date }) => ({
  id: l.id,
  tutorId: l.tutor_id,
  hoursWorked: l.hours_worked,
  ratePerHour: l.rate_per_hour,
  verified: l.verified,
  payoutStatus: l.payout_status,
  createdAt: l.created_at.toISOString(),
});

const serializeInvoice = (i: { id: string; customer_id: string; course_id: string | null; amount: number; currency: string; status: string; checkout_id: string | null; created_at: Date; paid_at: Date | null }) => ({
  id: i.id,
  customerId: i.customer_id,
  courseId: i.course_id,
  amount: i.amount,
  currency: i.currency,
  status: i.status,
  checkoutId: i.checkout_id,
  createdAt: i.created_at.toISOString(),
  paidAt: i.paid_at ? i.paid_at.toISOString() : null,
});

billingRouter.get("/billing/invoices", requireRoles("ADMIN", "STUDENT", "TUTOR", "PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    // Non-admin callers only ever see their own invoices.
    const where = req.user!.role === "ADMIN" ? {} : { customer_id: req.user!.id };
    const invoices = await prisma.invoices.findMany({ where, orderBy: { created_at: "desc" }, take: 100 });
    res.json({ invoices: invoices.map(serializeInvoice) });
  } catch (err) {
    next(err);
  }
});

billingRouter.get("/billing/invoices/:id", requireRoles("ADMIN", "STUDENT", "TUTOR", "PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await prisma.invoices.findUnique({ where: { id: req.params.id } });
    if (!invoice) return next(notFound("Invoice not found"));
    if (req.user!.role !== "ADMIN" && invoice.customer_id !== req.user!.id) {
      // Parents may read invoices of their linked students.
      if (req.user!.role === "PARENT") {
        const link = await prisma.parent_student_map.findFirst({
          where: { parent_id: req.user!.id, student_id: invoice.customer_id },
        });
        if (link) return res.json({ invoice: serializeInvoice(invoice) });
      }
      return next(forbidden());
    }
    res.json({ invoice: serializeInvoice(invoice) });
  } catch (err) {
    next(err);
  }
});

billingRouter.get("/billing/payouts", requireRoles("ADMIN", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    // Non-admin callers only ever see their own payouts.
    const where = req.user!.role === "ADMIN" ? {} : { tutor_id: req.user!.id };
    const payouts = await prisma.payouts.findMany({ where, orderBy: { created_at: "desc" }, take: 100 });
    res.json({ payouts: payouts.map(serializePayout) });
  } catch (err) {
    next(err);
  }
});

billingRouter.get("/billing/tutor-stats/:tutorId", requireRoles("ADMIN", "TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    if (req.user!.role === "TUTOR" && req.params.tutorId !== req.user!.id) {
      return next(forbidden("You can only read your own billing stats"));
    }
    const logs = await prisma.tutor_work_logs.findMany({ where: { tutor_id: req.params.tutorId } });
    const totalHours = logs.reduce((sum, l) => sum + l.hours_worked, 0);
    const totalAmount = logs.reduce((sum, l) => sum + l.hours_worked * l.rate_per_hour, 0);
    const verified = logs.filter((l) => l.verified).length;
    const pendingPayouts = logs.filter((l) => l.payout_status === "PENDING").length;
    res.json({ tutorId: req.params.tutorId, totalHours, totalAmount, verifiedLogs: verified, pendingPayouts });
  } catch (err) {
    next(err);
  }
});

billingRouter.get("/billing/work-logs", requireRoles("ADMIN"), async (_req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.tutor_work_logs.findMany({ orderBy: { created_at: "desc" }, take: 200 });
    res.json(logs.map(serializeWorkLog));
  } catch (err) {
    next(err);
  }
});

billingRouter.post("/billing/work-logs", requireRoles("TUTOR"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      hoursWorked: z.number().positive(),
      ratePerHour: z.number().positive(),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const log = await prisma.tutor_work_logs.create({
      data: {
        tutor_id: req.user!.id,
        hours_worked: parsed.data.hoursWorked,
        rate_per_hour: parsed.data.ratePerHour,
        verified: false,
        payout_status: "PENDING",
      },
    });
    res.status(201).json(serializeWorkLog(log));
  } catch (err) {
    next(err);
  }
});

billingRouter.patch("/billing/work-logs/:id/verify", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const log = await prisma.tutor_work_logs.findUnique({ where: { id: req.params.id } });
    if (!log) return next(notFound("Work log not found"));
    const updated = await prisma.tutor_work_logs.update({ where: { id: log.id }, data: { verified: true } });
    await logAudit(req, "billing.worklog.verify", "tutor_work_logs", log.id);
    await notify(log.tutor_id, { title: "Work log verified", body: "Your work log has been verified." });
    res.json(serializeWorkLog(updated));
  } catch (err) {
    next(err);
  }
});

billingRouter.post("/billing/payouts", requireRoles("ADMIN"), async (_req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const payouts = await calculateDuePayouts();
    res.json({ payouts: payouts.map((p) => ({ tutorId: p.tutorId, amount: p.amount })) });
  } catch (err) {
    next(err);
  }
});

billingRouter.patch("/billing/payouts/:id", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ status: z.enum(["ISSUED", "COMPLETED", "FAILED"]) }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const payout = await prisma.payouts.findUnique({ where: { id: req.params.id } });
    if (!payout) return next(notFound("Payout not found"));
    const data: { status: string; issued_at?: Date; completed_at?: Date } = { status: parsed.data.status };
    if (parsed.data.status === "ISSUED") data.issued_at = new Date();
    if (parsed.data.status === "COMPLETED") data.completed_at = new Date();
    const updated = await prisma.payouts.update({ where: { id: payout.id }, data: data as never });
    await logAudit(req, "billing.payout.update", "payout", payout.id, { status: parsed.data.status });
    if (parsed.data.status === "COMPLETED") {
      await notify(payout.tutor_id, { title: "Payout completed", body: "Your payout has been completed." });
    }
    res.json({ payout: serializePayout(updated) });
  } catch (err) {
    next(err);
  }
});

billingRouter.post("/billing/checkout", requireRoles("ADMIN", "STUDENT", "TUTOR", "PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({
      courseId: z.string().min(1),
      amount: z.number().min(0.01),
      currency: z.string().min(3).max(3).default("USD"),
    }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const invoice = await prisma.invoices.create({
      data: { customer_id: req.user!.id, course_id: parsed.data.courseId, amount: parsed.data.amount, currency: parsed.data.currency.toUpperCase(), status: "PENDING" },
    });
    if (!isBachsConfigured()) {
      return res.status(201).json({
        invoiceId: invoice.id,
        checkoutUrl: null,
        note: "Bachs.io checkout not configured.",
      });
    }
    const checkout = await createHostedCheckout({
      amount: invoice.amount,
      currency: invoice.currency,
      customerEmail: req.user!.email,
      reference: invoice.id,
      successUrl: `${env.APP_URL}/billing/success?invoiceId=${invoice.id}`,
      cancelUrl: `${env.APP_URL}/billing/cancel`,
    });
    if (!checkout) {
      return res.status(201).json({
        invoiceId: invoice.id,
        checkoutUrl: null,
        note: "Bachs.io checkout unavailable — retry later.",
      });
    }
    await prisma.invoices.update({ where: { id: invoice.id }, data: { checkout_id: checkout.checkoutId } });
    res.status(201).json({ invoiceId: invoice.id, checkoutUrl: checkout.checkoutUrl });
  } catch (err) {
    next(err);
  }
});

billingRouter.post("/billing/refunds", requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ invoiceId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const invoice = await prisma.invoices.findUnique({ where: { id: parsed.data.invoiceId } });
    if (!invoice) return next(notFound("Invoice not found"));
    if (invoice.status === "REFUNDED") {
      // Idempotent no-op: repeated refund requests neither re-call the
      // provider nor write duplicate audit rows.
      return res.json({ invoice: serializeInvoice(invoice), note: "Invoice already refunded." });
    }
    if (invoice.status !== "PAID") {
      return next(badRequest("Only paid invoices can be refunded"));
    }
    const refund = await refundPayment({ reference: invoice.id, checkoutId: invoice.checkout_id ?? undefined });
    if (refund.outcome === "failed") {
      return next(new AppError(502, "BAD_GATEWAY", "Bachs.io refund failed — invoice left untouched"));
    }
    if (refund.outcome === "confirmed" && !refund.refunded) {
      return next(unprocessable("Bachs.io did not confirm the refund — invoice left untouched"));
    }
    if (refund.outcome === "unconfigured") {
      logger.warn({ invoiceId: invoice.id }, "billing.refund: Bachs.io not configured — marking REFUNDED locally");
    }
    const updated = await prisma.invoices.update({ where: { id: invoice.id }, data: { status: "REFUNDED" } });
    await logAudit(req, "billing.refund", "invoice", invoice.id, { status: "REFUNDED" });
    res.json({ invoice: serializeInvoice(updated) });
  } catch (err) {
    next(err);
  }
});

/**
 * Bachs.io webhook endpoint. Deliberately unauthenticated (Bachs calls it
 * server-to-server); access is gated by the HMAC-SHA256 signature over the raw
 * request body instead. Must be mounted before express.json() so req.body is
 * still the raw buffer.
 */
export const bachsWebhookRouter: Router = Router();

bachsWebhookRouter.post("/billing/webhooks/bachs", express.raw({ type: "*/*" }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    // The Bachs.io signature header name is not documented in the sandbox we
    // have, so the accepted header names are configurable (comma-separated).
    let signature: string | undefined;
    for (const name of env.BACHS_WEBHOOK_SIGNATURE_HEADERS.split(",").map((n) => n.trim().toLowerCase()).filter(Boolean)) {
      const value = req.headers[name];
      const candidate = Array.isArray(value) ? value[0] : value;
      if (candidate) {
        signature = candidate;
        break;
      }
    }
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body ?? {});
    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ error: "Invalid signature" });
    }
    let event: Record<string, unknown>;
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      event = req.body as Record<string, unknown>;
    } else {
      try {
        event = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        return res.status(400).json({ error: "Invalid payload" });
      }
    }
    const eventType = typeof event.type === "string" ? event.type : "";
    logger.info({ type: eventType }, "bachs webhook received");

    const data = event.data && typeof event.data === "object" ? (event.data as Record<string, unknown>) : {};
    const pickReference = (...values: unknown[]): string | null => {
      for (const value of values) {
        if (typeof value === "string" && value) return value;
      }
      return null;
    };
    const reference = pickReference(
      event.reference, event.invoiceId, event.invoice_id,
      data.reference, data.invoiceId, data.invoice_id,
    );
    const checkoutRef = pickReference(
      event.checkoutId, event.checkout_id,
      data.checkoutId, data.checkout_id, data.id,
    );

    const isPaidEvent =
      ["payment.confirmed", "payment.succeeded", "payment-confirmed", "checkout.completed"].includes(eventType.toLowerCase()) ||
      (eventType.toLowerCase().includes("payment") && /(confirm|succeed|paid)/.test(eventType.toLowerCase()));
    if (!isPaidEvent) {
      return res.json({ received: true, matched: false, invoiceId: reference });
    }

    let invoice = reference ? await prisma.invoices.findUnique({ where: { id: reference } }) : null;
    if (!invoice && checkoutRef) {
      invoice = await prisma.invoices.findFirst({ where: { checkout_id: checkoutRef } });
    }
    if (!invoice) {
      return res.json({ received: true, matched: false, invoiceId: reference });
    }

    // Idempotency / status guard: only a PENDING invoice transitions to PAID.
    // Retried deliveries (and deliveries racing an admin refund) are matched
    // no-ops — no second receipt email, notification, or status overwrite.
    if (invoice.status !== "PENDING" || invoice.paid_at) {
      return res.json({ received: true, matched: true, invoiceId: invoice.id, invoice: serializeInvoice(invoice) });
    }

    const updated = await prisma.invoices.update({
      where: { id: invoice.id },
      data: { status: "PAID", paid_at: new Date() },
    });
    const customer = await prisma.users.findUnique({ where: { id: invoice.customer_id } });
    if (customer?.email) {
      await sendPaymentReceiptEmail(customer.email, {
        invoiceId: invoice.id,
        amount: invoice.amount,
        currency: invoice.currency,
      });
    }
    await notify(invoice.customer_id, { title: "Payment received", body: "Your invoice has been paid." });
    res.json({ received: true, matched: true, invoiceId: invoice.id, invoice: serializeInvoice(updated) });
  } catch (err) {
    next(err);
  }
});

export { prisma };
