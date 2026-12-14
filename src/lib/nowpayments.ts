/**
 * NOWPayments client (server only), the same integration as the MrAnabolics
 * store: create a payment for a USD amount, read its status, and verify the
 * signed payment notifications (IPN) NOWPayments posts to our webhook.
 *
 * Env: NOWPAYMENTS_API_KEY, NOWPAYMENTS_IPN_SECRET. NOWPAYMENTS_API_URL is
 * optional (defaults to production) so tests and the sandbox can point elsewhere.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Coin, PaymentStatus } from "@/lib/payments";

const API_URL = (process.env.NOWPAYMENTS_API_URL || "https://api.nowpayments.io/v1").replace(/\/+$/, "");

export const paymentsConfigured = () =>
  Boolean(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_IPN_SECRET);

type NowPayment = {
  payment_id?: string | number;
  id?: string | number;
  payment_status: string;
  pay_address?: string;
  pay_amount?: number | string;
  pay_currency?: string;
  price_amount?: number | string;
  price_currency?: string;
  order_id?: string;
};

export type PaymentQuote = {
  paymentId: string;
  status: PaymentStatus;
  payAmount: number;
  payAddress: string;
};

async function call(path: string, init: RequestInit & { timeout?: number } = {}) {
  const key = process.env.NOWPAYMENTS_API_KEY;
  if (!key) throw new Error("NOWPAYMENTS_API_KEY is not set");
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "x-api-key": key, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
    // NOWPayments has been measured taking most of a minute to answer.
    signal: AbortSignal.timeout(init.timeout ?? 25_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Their error body explains (e.g. amount below the coin's minimum); never echo the key.
    const message = typeof data?.message === "string" ? data.message : `status ${res.status}`;
    throw new Error(`NOWPayments: ${message}`);
  }
  return data as NowPayment;
}

/** NOWPayments' status → ours. */
export function mapStatus(s: string): PaymentStatus {
  switch (s) {
    case "waiting":
      return "waiting";
    case "confirming":
    case "confirmed":
    case "sending":
      return "confirming";
    case "partially_paid":
      return "partially_paid";
    case "finished":
      return "paid";
    case "expired":
      return "expired";
    case "failed":
    case "refunded":
      return "failed";
    default:
      return "waiting";
  }
}

/** One payment for an order total (USD). The server's total, never the browser's. */
export async function createPayment(input: {
  orderId: string;
  amountUsd: number;
  coin: Coin;
  callbackUrl: string;
}): Promise<PaymentQuote> {
  const p = await call("/payment", {
    method: "POST",
    body: JSON.stringify({
      price_amount: input.amountUsd,
      price_currency: "usd",
      pay_currency: input.coin,
      order_id: input.orderId,
      order_description: `Order ${input.orderId}`,
      ipn_callback_url: input.callbackUrl,
    }),
  });
  const paymentId = p.payment_id ?? p.id;
  if (!paymentId || !p.pay_address || p.pay_amount == null) {
    throw new Error("NOWPayments: the payment came back without an id, address or amount");
  }
  return {
    paymentId: String(paymentId),
    status: mapStatus(p.payment_status),
    payAmount: Number(p.pay_amount),
    payAddress: p.pay_address,
  };
}

/** The live status of a payment, read with our API key (trusted like a verified IPN). */
export async function getPayment(paymentId: string) {
  const p = await call(`/payment/${encodeURIComponent(paymentId)}`, { timeout: 20_000 });
  return {
    paymentId: String(p.payment_id ?? p.id ?? paymentId),
    status: mapStatus(p.payment_status),
    priceAmount: Number(p.price_amount),
    orderId: p.order_id,
  };
}

/* ── IPN verification ─────────────────────────────────────────────────────
 * NOWPayments signs HMAC-SHA512 (hex) of the JSON body with its keys sorted
 * alphabetically (recursively), using the IPN secret. Both the sorted form
 * and the raw body are checked, in constant time.
 */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((out, k) => {
        out[k] = sortKeys((value as Record<string, unknown>)[k]);
        return out;
      }, {});
  }
  return value;
}

function sameHex(a: string, b: string) {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b.toLowerCase(), "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function signIpn(body: string, secret: string) {
  return createHmac("sha512", secret).update(body, "utf8").digest("hex");
}

export function verifyIpn(body: string, signature: string | null) {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret || !signature) return false;
  try {
    const sorted = JSON.stringify(sortKeys(JSON.parse(body)));
    return sameHex(signIpn(sorted, secret), signature) || sameHex(signIpn(body, secret), signature);
  } catch {
    return false;
  }
}
