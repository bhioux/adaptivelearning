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

/**
 * Refund call outcome. Distinguishes unconfigured degradation (local-only
 * marking is acceptable in dev) from provider failure and from a provider
 * response that never explicitly confirms the refund.
 */
export type RefundOutcome =
  | { outcome: "unconfigured" }
  | { outcome: "confirmed"; refunded: boolean }
  | { outcome: "failed" };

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

export async function refundPayment(params: RefundParams): Promise<RefundOutcome> {
  if (!env.BACHS_SECRET_KEY) {
    logger.warn("bachs: BACHS_SECRET_KEY absent — refund skipped");
    return { outcome: "unconfigured" };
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
      return { outcome: "failed" };
    }
    const payload: unknown = await response.json().catch(() => null);
    logger.debug({ payload }, "bachs: refund response payload");
    // Derive the refunded flag from an explicit provider signal only: either a
    // boolean refunded field or a status that names a refund/success state.
    const status =
      (payload && typeof payload === "object"
        ? readString(payload, ["status"])
        : null) ?? readString(nestedData(payload), ["status"]);
    const refundedFlag =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>).refunded
        : undefined;
    const statusText = (status ?? "").toLowerCase();
    const refunded =
      refundedFlag === true ||
      (typeof statusText === "string" && statusText.length > 0 && /refund|succeed|succeeded|complete/.test(statusText));
    return { outcome: "confirmed", refunded };
  } catch (err) {
    logger.warn({ err }, "bachs: refund request threw");
    return { outcome: "failed" };
  }
}

export function verifyWebhookSignature(rawBody: string | Buffer, signature?: string | null): boolean {
  const secret = env.BACHS_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const body = typeof rawBody === "string" ? rawBody : Buffer.from(rawBody).toString("utf8");
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  // Providers commonly prefix signatures with a scheme (sha256=…, v1=…) or send
  // comma-separated scheme lists; strip any prefix before comparing digests.
  const candidates = new Set<string>();
  for (const part of signature.split(",")) {
    const segment = part.trim();
    if (!segment) continue;
    candidates.add(segment);
    const eq = segment.indexOf("=");
    if (eq > 0) candidates.add(segment.slice(eq + 1).trim());
  }
  for (const candidate of candidates) {
    if (/^[0-9a-fA-F]{64}$/.test(candidate)) {
      const sigBuf = Buffer.from(candidate, "hex");
      if (timingSafeEqual(expectedBuf, sigBuf)) return true;
    } else if (/^[+/=A-Za-z0-9]{40,}$/.test(candidate)) {
      // base64-encoded digest fallback
      try {
        const sigBuf = Buffer.from(candidate, "base64");
        if (sigBuf.length === expectedBuf.length && timingSafeEqual(expectedBuf, sigBuf)) return true;
      } catch {
        // not base64 — ignore
      }
    }
  }
  return false;
}
