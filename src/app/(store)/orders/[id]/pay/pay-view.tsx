"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Hourglass, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { useStore } from "@/lib/store";
import { coinInfo, paymentOpen, paymentStatusLabel, type PaymentMethod, type PaymentStatus } from "@/lib/payments";
import type { OrderStatus } from "@/lib/catalog";
import { PageBar } from "@/components/page-bar";
import { PageTitle } from "@/components/page-title";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";

type Payment = {
  id: string;
  status: OrderStatus;
  total: number;
  coin: PaymentMethod;
  paymentStatus: PaymentStatus;
  payAmount: number | null;
  payAddress: string | null;
  paidAt: string | null;
};

/** The server re-reads NOWPayments at most every 20 s, so asking faster only costs function calls. */
const POLL_MS = 20_000;

type Fetched = { kind: "ok"; payment: Payment } | { kind: "missing" } | { kind: "offline" };

async function fetchPayment(id: string, token: string | null): Promise<Fetched> {
  try {
    const qs = token ? `?t=${encodeURIComponent(token)}` : "";
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}/payment${qs}`, { cache: "no-store" });
    if (res.status === 404 || res.status === 401) return { kind: "missing" };
    if (!res.ok) return { kind: "offline" };
    return { kind: "ok", payment: ((await res.json()) as { payment: Payment }).payment };
  } catch {
    return { kind: "offline" };
  }
}

/** Coin amounts as NOWPayments quoted them: no rounding, no trailing zeros. */
const coinAmount = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 12, useGrouping: false });

export function PayView({ id }: { id: string }) {
  const token = useSearchParams().get("t");
  const viewer = useStore((s) => s.viewer);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);

  // First load, then every 20 s while the payment is open and the tab is visible.
  // Signing in can grant access without a token, so the viewer is a dependency.
  const open = !payment || paymentOpen(payment.paymentStatus);
  const viewerId = viewer?.id;
  useEffect(() => {
    let live = true;
    const apply = (r: Fetched) => {
      if (!live) return;
      if (r.kind === "missing") setMissing(true);
      else if (r.kind === "offline") setOffline(true);
      else {
        setPayment(r.payment);
        setOffline(false);
      }
    };
    fetchPayment(id, token).then(apply);
    const timer = open
      ? setInterval(() => {
          if (document.visibilityState === "visible") fetchPayment(id, token).then(apply);
        }, POLL_MS)
      : undefined;
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, token, open, viewerId]);

  if (missing) {
    return (
      <>
        <PageBar title="Payment" back="/orders" />
        <EmptyState
          figure="?"
          title="Payment not found"
          body="Open the payment link from checkout on this device, or sign in to the account that placed the order."
          href="/orders"
          cta="Your orders"
        />
      </>
    );
  }

  const coin = coinInfo(payment?.coin);
  const symbol = coin?.symbol ?? "crypto";

  return (
    <>
      <PageBar title="" back={`/orders/${id}`} />
      <div className="mx-auto max-w-[90rem] px-4 md:px-6 lg:px-10">
        <PageTitle
          title={payment?.paymentStatus === "paid" ? "Paid" : `Pay in ${symbol}`}
          meta={
            <>
              Order{" "}
              <Link href={`/orders/${id}`} className="font-semibold text-ink hover:underline">
                #{id}
              </Link>
              {payment && <> · {money(payment.total)}</>}
            </>
          }
        />

        {!payment ? (
          <p role="status" className="py-10 text-ink-2">
            {offline ? "Couldn’t reach the store. Retrying…" : "Loading your payment details…"}
          </p>
        ) : (
          <div
            // The support chat offers payment help only while this is present.
            data-payment-open={paymentOpen(payment.paymentStatus) || undefined}
            className="grid gap-10 md:grid-cols-12 md:gap-12"
          >
            <div className="space-y-6 md:col-span-7 lg:col-span-8">
              <StatusBanner payment={payment} symbol={symbol} />

              {paymentOpen(payment.paymentStatus) && payment.payAmount != null && payment.payAddress && (
                <>
                  <CopyField
                    label="Send exactly"
                    value={coinAmount(payment.payAmount)}
                    display={
                      <span className="font-display text-[clamp(2rem,9vw,3.5rem)] leading-none tabular-nums">
                        {coinAmount(payment.payAmount)} <span className="text-ink-2">{symbol}</span>
                      </span>
                    }
                  />
                  <CopyField
                    label={`To this ${coin?.name ?? ""} address`}
                    value={payment.payAddress}
                    display={<span className="font-mono text-[0.9375rem] leading-relaxed break-all">{payment.payAddress}</span>}
                  />
                  <ul className="space-y-2 text-sm leading-relaxed text-ink-2">
                    <li>
                      Send on <strong className="text-ink">{coin?.network}</strong> only. Coins sent on another network
                      can’t be recovered.
                    </li>
                    <li>Send the full amount in one transaction. Your wallet’s network fee is on top of it.</li>
                    <li>This address is for this order only. Don’t reuse it.</li>
                    <li>This page checks for your payment every 20 seconds; you can close it and come back with the same link.</li>
                  </ul>
                </>
              )}
            </div>

            <aside className="md:col-span-5 lg:col-span-4">
              <div className="rounded-lg bg-surface p-5 md:sticky md:top-24">
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-2">Order</dt>
                    <dd className="font-semibold">#{payment.id}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-2">Total</dt>
                    <dd className="font-semibold tabular-nums">{money(payment.total)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-2">Coin</dt>
                    <dd className="font-semibold">{coin ? `${coin.name} (${coin.symbol})` : "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-2">Status</dt>
                    <dd className="font-semibold">{paymentStatusLabel(payment.paymentStatus)}</dd>
                  </div>
                </dl>
                <Link href={`/orders/${id}`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-5 w-full")}>
                  View order
                </Link>
                <p className="mt-3 text-xs leading-relaxed text-ink-2">Payments are processed by NOWPayments.</p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

function StatusBanner({ payment, symbol }: { payment: Payment; symbol: string }) {
  const s = payment.paymentStatus;
  const tone =
    s === "paid"
      ? "bg-ink text-primary-foreground"
      : s === "expired" || s === "failed" || s === "partially_paid"
        ? "border border-ink"
        : "bg-surface";
  const Icon = s === "paid" ? Check : s === "expired" || s === "failed" || s === "partially_paid" ? TriangleAlert : Hourglass;
  const text: Record<PaymentStatus, React.ReactNode> = {
    none: "This order has no crypto payment.",
    waiting: <>Waiting for your {symbol} payment.</>,
    confirming: <>Payment detected. Waiting for the network to confirm it; nothing more to send.</>,
    partially_paid: (
      <>
        We received less than the amount due. Send the rest to the same address, or contact us with order #{payment.id}.
      </>
    ),
    paid: (
      <>
        Payment received. Your order is confirmed and we’ll ship it next.{" "}
        <Link href={`/orders/${payment.id}`} className="font-bold underline underline-offset-2">Track it here</Link>.
      </>
    ),
    expired: (
      <>
        This payment expired and the order was cancelled. Don’t send anything to its address.{" "}
        <Link href="/cart" className="font-bold underline underline-offset-2">Order again from your cart</Link>.
      </>
    ),
    failed: (
      <>
        This payment failed and the order was cancelled. Don’t send anything to its address. Contact us with order #
        {payment.id} if you already paid.
      </>
    ),
  };
  return (
    <div role="status" className={cn("flex gap-3 rounded-lg p-4 text-[0.9375rem] leading-relaxed", tone)}>
      <Icon className={cn("mt-0.5 size-5 shrink-0", (s === "waiting" || s === "confirming") && "motion-safe:animate-pulse")} />
      <p>{text[s]}</p>
    </div>
  );
}

function CopyField({ label, value, display }: { label: string; value: string; display: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the value is selectable */
    }
  };
  return (
    <div className="border-t-[3px] border-ink pt-3">
      <p className="label-caps text-ink-2">{label}</p>
      <div className="mt-2 flex items-start justify-between gap-4">
        <div className="min-w-0 select-all">{display}</div>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label.toLowerCase()}`}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-ink-2"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
