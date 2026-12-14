/**
 * The payment page link carries a signed token so a guest (no account) can
 * reopen their own payment, while order numbers alone (CB + 5 digits) stay
 * useless to anyone guessing. Signed with SESSION_SECRET; scoped to one order.
 */
import { signToken, verifyToken } from "@/lib/crypto";

const secret = () => process.env.SESSION_SECRET ?? "";
const DAYS_30 = 30 * 24 * 60 * 60 * 1000;

export const payTokensConfigured = () => secret().length >= 32;

export function payToken(orderId: string) {
  return signToken({ k: "pay", o: orderId, exp: Date.now() + DAYS_30 }, secret());
}

export async function checkPayToken(token: string | null | undefined, orderId: string) {
  const p = await verifyToken<{ k?: string; o?: string; exp: number }>(token, secret());
  return !!p && p.k === "pay" && p.o === orderId;
}
