/**
 * Crypto payment vocabulary shared by the browser and the server. Payments go
 * through NOWPayments (src/lib/nowpayments.ts, server only): the order is
 * priced in USD on the server, NOWPayments quotes the coin amount and a
 * one-time address, and a signed webhook reports when it clears.
 */

export const COINS = [
  { id: "btc", name: "Bitcoin", symbol: "BTC", network: "the Bitcoin network" },
  { id: "eth", name: "Ethereum", symbol: "ETH", network: "the Ethereum mainnet (ERC-20 network)" },
] as const;

export type Coin = (typeof COINS)[number]["id"];
export const COIN_IDS = COINS.map((c) => c.id) as [Coin, ...Coin[]];

export const coinInfo = (id: string | undefined) => COINS.find((c) => c.id === id);

/** Older orders may carry the retired card / ACH values. */
export type PaymentMethod = Coin | "card" | "ach";

export function paymentName(m: PaymentMethod | undefined) {
  if (m === "card") return "Card";
  if (m === "ach") return "Bank transfer";
  return coinInfo(m)?.name ?? "Crypto";
}

/**
 * Our payment states. NOWPayments' own statuses map onto these:
 * waiting → waiting; confirming / confirmed / sending → confirming;
 * partially_paid → partially_paid; finished → paid; failed / refunded → failed; expired → expired.
 */
export const PAYMENT_STATUSES = ["none", "waiting", "confirming", "partially_paid", "paid", "failed", "expired"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function paymentStatusLabel(s: PaymentStatus | undefined) {
  switch (s) {
    case "waiting":
      return "Awaiting payment";
    case "confirming":
      return "Payment confirming";
    case "partially_paid":
      return "Underpaid";
    case "paid":
      return "Paid";
    case "failed":
      return "Payment failed";
    case "expired":
      return "Payment expired";
    default:
      return "No payment";
  }
}

/** Still waiting on the customer or the network. */
export const paymentOpen = (s: PaymentStatus | undefined) => s === "waiting" || s === "confirming" || s === "partially_paid";
