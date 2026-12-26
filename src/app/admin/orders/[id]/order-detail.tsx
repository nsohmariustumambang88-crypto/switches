"use client";

import { coinInfo, paymentName, paymentStatusLabel } from "@/lib/payments";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money, formatDayTime } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/catalog";
import { adminRequest, useAdmin } from "@/components/admin/use-admin";
import { AdminTitle, Field, Loading, Notice, Section, Shot, TextInput } from "@/components/admin/admin-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { FFL_EZ_CHECK_URL } from "@/lib/ffl";
import type { Journey } from "@/lib/data/audience";
import { VisitPath } from "@/components/admin/visit-path";
import { deliveryName } from "@/lib/delivery";
import { StatusChip, orderHasFirearm, statusLabel } from "@/app/(store)/orders/order-shared";

const FLOW: OrderStatus[] = ["placed", "shipped", "at-ffl", "complete"];

/** Button wording for advancing to each status. */
const ACTION: Record<OrderStatus, (ffl: boolean) => string> = {
  placed: () => "Mark placed",
  shipped: () => "Mark shipped",
  "at-ffl": (ffl) => (ffl ? "Mark arrived at FFL" : "Mark out for delivery"),
  complete: (ffl) => (ffl ? "Mark picked up" : "Mark delivered"),
  cancelled: () => "Cancel order",
};

/** /admin/orders/:id — GET + PATCH /api/admin/orders/:id */
export function OrderDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useAdmin<{ demo: boolean; order: Order; journey: Journey }>(`/api/admin/orders/${encodeURIComponent(id)}`);
  const [carrier, setCarrier] = useState<string | null>(null);
  const [tracking, setTracking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (loading || !data) return <Loading />;
  const o = data.order;
  const ffl = orderHasFirearm(o);
  const idx = FLOW.indexOf(o.status);
  const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null;
  // A firearm can't ship until the receiving dealer's license is verified (the API enforces it too).
  const licenseHold = ffl && !o.ffl?.verifiedAt && next !== null && next !== "placed";

  const save = async (patch: Record<string, unknown>, message: string) => {
    setBusy(true);
    try {
      await adminRequest(`/api/admin/orders/${encodeURIComponent(o.id)}`, "PATCH", patch);
      toast.success(message);
      setCarrier(null);
      setTracking(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link href="/admin/orders" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline">
        <ArrowLeft className="size-4" /> Orders
      </Link>
      <AdminTitle
        title={`#${o.id}`}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <StatusChip status={o.status} ffl={ffl} />
            {formatDayTime(o.date)} · {o.email} · {paymentName(o.payment)} · {paymentStatusLabel(o.paymentStatus)} · {deliveryName(o.delivery)}
          </span>
        }
        actions={
          <>
            {next && (
              <Button
                size="lg"
                disabled={busy || data.demo || licenseHold}
                title={licenseHold ? "Verify the FFL dealer’s license first" : undefined}
                onClick={() => save({ status: next }, `Order updated: ${statusLabel(next, ffl)}`)}
              >
                <Check />
                {ACTION[next](ffl)}
              </Button>
            )}
            {o.status !== "cancelled" && o.status !== "complete" && (
              <Button size="lg" variant="outline" disabled={busy || data.demo} onClick={() => save({ status: "cancelled" }, "Order cancelled")}>
                Cancel order
              </Button>
            )}
          </>
        }
      />
      {data.demo && <div className="mb-6"><Notice>Sample order — status changes need the database connected.</Notice></div>}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <Section title="Items">
            <ul className="divide-y divide-ink/12 border-b border-ink/12">
              {o.items.map((i) => (
                <li key={i.slug + (i.rounds ?? "")} className="flex items-center gap-4 py-3">
                  <Shot image={i.image} alt={i.name ?? i.slug} size={64} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{i.name ?? i.slug}</span>
                    <span className="text-xs text-ink-2">
                      Qty {i.qty}
                      {i.rounds ? ` · ${i.rounds} rds` : ""}
                      {i.ffl ? " · FFL transfer" : ""}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{money((i.unitPrice ?? 0) * i.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink-2">Subtotal</dt><dd className="tabular-nums">{money(o.subtotal ?? 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-2">Shipping</dt><dd className="tabular-nums">{o.shipping ? money(o.shipping) : "Free"}</dd></div>
              <div className="flex justify-between border-t border-ink pt-2 text-base font-extrabold"><dt>Total</dt><dd className="tabular-nums">{money(o.total ?? 0)}</dd></div>
            </dl>
          </Section>

          <Section title="Fulfilment">
            <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
              <Field label="Carrier" htmlFor="carrier">
                <TextInput id="carrier" value={carrier ?? (o.carrier === "Pending" ? "" : o.carrier)} onChange={(e) => setCarrier(e.target.value)} placeholder="UPS, FedEx…" />
              </Field>
              <Field label="Tracking number" htmlFor="tracking">
                <TextInput id="tracking" value={tracking ?? (o.tracking === "—" ? "" : o.tracking)} onChange={(e) => setTracking(e.target.value)} />
              </Field>
              <Button
                size="lg"
                variant="outline"
                disabled={busy || data.demo || (carrier === null && tracking === null)}
                onClick={() => save({ carrier: carrier ?? o.carrier, tracking: tracking ?? o.tracking }, "Tracking saved")}
              >
                Save
              </Button>
            </div>
          </Section>
        </div>

        <div className="space-y-10 lg:col-span-5">
          <Section title="Timeline">
            <ol className="space-y-4">
              {o.events.map((e) => (
                <li key={e.status} className="flex items-start gap-3">
                  <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg", e.at ? "bg-ink text-primary-foreground" : "border-2 border-ink/25")}>
                    {e.at && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                  <span className="text-sm">
                    <span className={cn("block font-bold", !e.at && "text-ink-2")}>{statusLabel(e.status, ffl)}</span>
                    <span className="text-ink-2">{e.at ? formatDayTime(e.at) : "Pending"}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Section>

          {o.paymentStatus && o.paymentStatus !== "none" && (
            <Section title="Payment">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-ink-2">Method</dt><dd className="font-semibold">{paymentName(o.payment)} via NOWPayments</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-ink-2">Status</dt><dd className="font-semibold">{paymentStatusLabel(o.paymentStatus)}</dd></div>
                {o.pay && (
                  <div className="flex justify-between gap-4"><dt className="text-ink-2">Amount quoted</dt><dd className="font-semibold tabular-nums">{o.pay.amount} {coinInfo(o.payment)?.symbol}</dd></div>
                )}
                {o.paidAt && (
                  <div className="flex justify-between gap-4"><dt className="text-ink-2">Paid</dt><dd className="font-semibold">{formatDayTime(o.paidAt)}</dd></div>
                )}
                {o.paymentId && (
                  <div className="flex justify-between gap-4"><dt className="text-ink-2">NOWPayments ID</dt><dd className="font-mono">{o.paymentId}</dd></div>
                )}
                {o.pay && (
                  <div><dt className="text-ink-2">Pay-in address</dt><dd className="mt-1 font-mono text-xs break-all">{o.pay.address}</dd></div>
                )}
              </dl>
              {o.paymentStatus !== "paid" && o.status !== "cancelled" && (
                <p className="mt-3 text-xs leading-relaxed text-ink-2">Don’t ship until the payment shows as Paid. Underpaid orders can be settled from the NOWPayments dashboard.</p>
              )}
            </Section>
          )}

          {o.ffl && (
            <Section title="FFL dealer">
              <p className="text-sm leading-relaxed">
                <strong className="block">{o.ffl.name}</strong>
                {o.ffl.address}
                {o.ffl.license && <span className="mt-1 block font-mono">FFL {o.ffl.license}</span>}
                {(o.ffl.phone || o.ffl.email) && (
                  <span className="block text-ink-2">{[o.ffl.phone, o.ffl.email].filter(Boolean).join(" · ")}</span>
                )}
                <span className="mt-1 block text-xs text-ink-2">
                  {o.ffl.source === "buyer" ? "Entered by the buyer at checkout." : "From your dealer list."}
                </span>
              </p>
              {o.ffl.verifiedAt ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4 text-sm">
                  <span className="flex items-center gap-2 font-semibold">
                    <Check className="size-4" strokeWidth={3} /> License verified {formatDayTime(o.ffl.verifiedAt)}
                  </span>
                  {o.status === "placed" && (
                    <button
                      type="button"
                      disabled={busy || data.demo}
                      onClick={() => save({ fflVerified: false }, "License check undone")}
                      className="cursor-pointer text-xs font-bold underline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Undo
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-ink p-4 text-sm leading-relaxed">
                  <strong className="block">Check this license before shipping</strong>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-2">
                    <li>Look it up on ATF FFL eZ Check with the first 3 and last 5 characters of the number. The name and premises address must match.</li>
                    <li>Get a signed copy of the license from the dealer and keep it on file.</li>
                    <li>Ship only to the premises address on the license.</li>
                  </ol>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a href={FFL_EZ_CHECK_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
                      FFL eZ Check <ExternalLink />
                    </a>
                    <Button size="lg" disabled={busy || data.demo} onClick={() => save({ fflVerified: true }, "License marked verified")}>
                      <Check /> Mark license verified
                    </Button>
                  </div>
                  <p className="mt-3 text-xs text-ink-2">If the license doesn’t check out, email the buyer to choose another dealer, or cancel the order.</p>
                </div>
              )}
            </Section>
          )}

          {o.billing && (
            <Section title="Billing">
              <p className="text-sm leading-relaxed">
                <strong className="block">{o.billing.name}</strong>
                {o.billing.line1}, {o.billing.city}, {o.billing.state} {o.billing.zip}
                {o.billing.phone && <span className="block text-ink-2">{o.billing.phone}</span>}
              </p>
            </Section>
          )}
        </div>
      </div>

      {!data.demo && (
        <Section title="Path to purchase" className="mt-10">
          {data.journey ? (
            <>
              <p className="mb-4 text-sm text-ink-2">
                First came {data.journey.source === "direct" ? "directly" : `from ${data.journey.source}`}
                {data.journey.landing && <> and landed on <strong className="text-ink">{data.journey.landing}</strong></>}.{" "}
                <Link href={`/admin/audience/visitors/${data.journey.visitorId}`} className="font-bold text-ink underline underline-offset-2">
                  Full path
                </Link>
              </p>
              <VisitPath visits={data.journey.visits} />
            </>
          ) : (
            <p className="text-sm text-ink-2">
              No browsing path for this order. It was placed before visit recording started, the browser blocks cookies, or the visitor was forgotten.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
