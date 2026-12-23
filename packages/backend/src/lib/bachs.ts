import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";
import { logger } from "./logger";

/**
 * Bachs.io payments REST client. Uses global fetch only — no SDK dependency.
 * Every call degrades to null when Bachs is unconfigured or unreachable so
 * billing routes stay functional in local/dev environments.
 */

export interface HostedCheckoutParams {
  amount: number;
  currency: string;
  customerEmail: string;
  reference: string;
  successUrl: string;
  cancelUrl: string;
}

export interface HostedCheckoutResult {
  checkoutId: string;
  checkoutUrl: string;
}

export interface RefundParams {
  reference?: string;
  checkoutId?: string;
  amount?: number;
}

export interface RefundResult {
  refunded: boolean;
}

export function isBachsConfigured(): boolean {
  return Boolean(env.BACHS_SECRET_KEY);
}

function readString(source: unknown, keys: string[]): string | null {
  if (!source || typeof source !== "object") return null;
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
  }
  return null;
}

function nestedData(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") return null;
  const data = (payload as Record<string, unknown>).data;
  return data && typeof data === "object" ? data : null;
}

export async function createHostedCheckout(params: HostedCheckoutParams): Promise<HostedCheckoutResult | null> {
  if (!env.BACHS_SECRET_KEY) {
    logger.warn("bachs: BACHS_SECRET_KEY absent — hosted checkout skipped");
    return null;
  }
  try {
    const response = await fetch(`${env.BACHS_API_BASE}/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.BACHS_SECRET_KEY}`,
      },
      body: JSON.stringify({
        amount: params.amount,
        currency: params.currency,
        customer_email: params.customerEmail,
        reference: params.reference,
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
      }),
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, "bachs: checkout request failed");
      return null;
    }
    const payload: unknown = await response.json();
    logger.debug({ payload }, "bachs: checkout response payload");
    const idKeys = ["id", "checkout_id", "checkoutId"];
    const urlKeys = ["url", "checkout_url", "checkoutUrl", "hosted_url", "payment_url"];
    const checkoutId =
      readString(payload, idKeys) ?? readString(nestedData(payload), idKeys);
    const checkoutUrl =
      readString(payload, urlKeys) ?? readString(nestedData(payload), urlKeys);
    if (!checkoutId || !checkoutUrl) {
      logger.warn({ payload }, "bachs: checkout response missing id/url fields");
      return null;
    }
    return { checkoutId, checkoutUrl };
  } catch (err) {
    logger.warn({ err }, "bachs: checkout request threw");
    return null;
  }
}

export async function refundPayment(params: RefundParams): Promise<RefundResult | null> {
  if (!env.BACHS_SECRET_KEY) {
    logger.warn("bachs: BACHS_SECRET_KEY absent — refund skipped");
    return null;
  }
  try {
    const response = await fetch(`${env.BACHS_API_BASE}/refunds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.BACHS_SECRET_KEY}`,
      },
      body: JSON.stringify({
        reference: params.reference,
        checkout_id: params.checkoutId,
        amount: params.amount,
      }),
    });
    if (!response.ok) {
      logger.warn({ status: response.status }, "bachs: refund request failed");
      return null;
    }
    const payload: unknown = await response.json().catch(() => null);
    logger.debug({ payload }, "bachs: refund response payload");
    const refunded =
      readString(payload, ["status"])?.toLowerCase().includes("refund") ||
      (payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).refunded !== false
        : true);
    return { refunded: Boolean(refunded) };
  } catch (err) {
    logger.warn({ err }, "bachs: refund request threw");
    return null;
  }
}

export function verifyWebhookSignature(rawBody: string | Buffer, signature?: string | null): boolean {
  const secret = env.BACHS_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const body = typeof rawBody === "string" ? rawBody : Buffer.from(rawBody).toString("utf8");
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
