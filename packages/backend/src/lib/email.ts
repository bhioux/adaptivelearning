import { Resend } from "resend";
import { env } from "../config/env";
import { logger } from "./logger";

const resend = new Resend(env.RESEND_API_KEY ?? "re_placeholder");

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(params: SendEmailParams): Promise<void> {
  if (env.NODE_ENV !== "production") {
    logger.info({ to: params.to, subject: params.subject, apiKey: env.RESEND_API_KEY ?? "(not set)" }, "email send skipped in non-production env");
    return;
  }
  await resend.emails.send({
    from: `Adaptive Learning <noreply@${env.APP_URL?.replace(/https?:\/\//, "") ?? "adaptivelearning.app"}>`,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });
}

export async function sendVerificationEmail(to: string, verifyUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: "Verify your email address",
    html: `
      <h1>Verify your email</h1>
      <p>Click the link below to verify your email address:</p>
      <p><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p>This link expires in 24 hours.</p>
    `,
    text: `Verify your email: ${verifyUrl}\nThis link expires in 24 hours.`,
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: "Reset your password",
    html: `
      <h1>Reset your password</h1>
      <p>Click the link below to reset your password:</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>This link expires in 1 hour. If you did not request a reset, ignore this email.</p>
    `,
    text: `Reset your password: ${resetUrl}\nThis link expires in 1 hour.`,
  });
}

export interface ReminderEmailParams {
  name: string;
  sessionTitle: string;
  sessionTime: string;
}

export async function sendReminderEmail(to: string, params: ReminderEmailParams): Promise<void> {
  const { name, sessionTitle, sessionTime } = params;
  await sendEmail({
    to,
    subject: `Reminder: ${sessionTitle} is starting soon`,
    html: `
      <h1>Upcoming Live Class</h1>
      <p>Hi ${name},</p>
      <p>Your live class <strong>${sessionTitle}</strong> is starting at <strong>${sessionTime}</strong>.</p>
      <p>Log in to join your class on time.</p>
    `,
    text: `Hi ${name}, your live class "${sessionTitle}" starts at ${sessionTime}.`,
  });
}

export interface PaymentReceiptEmailParams {
  invoiceId: string;
  amount: number;
  currency: string;
}

export async function sendPaymentReceiptEmail(to: string, params: PaymentReceiptEmailParams): Promise<void> {
  const { invoiceId, amount, currency } = params;
  await sendEmail({
    to,
    subject: "Your payment receipt",
    html: `
      <h1>Payment Received</h1>
      <p>Thanks for your payment. Invoice <strong>${invoiceId}</strong> for <strong>${amount} ${currency}</strong> is now marked as paid.</p>
      <p>You can view the invoice from your dashboard.</p>
    `,
    text: `Payment received for invoice ${invoiceId}: ${amount} ${currency}.`,
  });
}

export interface ProgressReportEmailParams {
  name: string;
  reportHtml: string;
}

export async function sendProgressReportEmail(to: string, params: ProgressReportEmailParams): Promise<void> {
  const { name, reportHtml } = params;
  await sendEmail({
    to,
    subject: "Your weekly progress report",
    html: `
      <h1>Weekly Progress Report</h1>
      <p>Hi ${name},</p>
      ${reportHtml}
      <p>Keep up the great work!</p>
    `,
    text: `Hi ${name}, your weekly progress report is ready. Log in to view details.`,
  });
}
