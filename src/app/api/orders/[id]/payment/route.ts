import { hasDatabase } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, notConnected } from "@/lib/api";
import { paymentOpen } from "@/lib/payments";
import { getPayment, paymentsConfigured } from "@/lib/nowpayments";
import { checkPayToken } from "@/lib/pay-token";
import { applyPayment, getPaymentView } from "@/lib/data/orders";

const RECHECK_MS = 20_000;

/**
 * GET /api/orders/:id/payment?t=<token> — what the payment page shows: the
 * coin, amount, address and status. Allowed with the order's signed payment
 * token, or for the signed-in customer who placed it, or an admin.
 *
 * While the payment is open, the status is re-read from NOWPayments at most
 * every 20 seconds, so payments clear even where the webhook can't reach us
 * (local development, a preview URL).
 */
export async function GET(req: Request, ctx: RouteContext<"/api/orders/[id]/payment">) {
  if (!hasDatabase) return notConnected();
  const id = (await ctx.params).id.toUpperCase();
  if (!/^CB\d{5}$/.test(id)) return fail(404, "Order not found.");

  let view = await getPaymentView(id);
  if (!view) return fail(404, "Order not found.");

  let allowed = await checkPayToken(new URL(req.url).searchParams.get("t"), id);
  if (!allowed) {
    const viewer = await getViewer();
    allowed = !!viewer && (viewer.id === view.userId || viewer.role === "admin");
  }
  if (!allowed) return fail(404, "Order not found.");

  const stale = !view.checkedAt || Date.now() - Date.parse(view.checkedAt) > RECHECK_MS;
  if (paymentOpen(view.paymentStatus) && view.paymentId && stale && paymentsConfigured()) {
    try {
      const live = await getPayment(view.paymentId);
      const r = await applyPayment(id, {
        paymentId: live.paymentId,
        status: live.status,
        priceAmount: Number.isFinite(live.priceAmount) ? live.priceAmount : undefined,
      });
      if (r.changed) await audit("nowpayments", "payment.status", id, { from: r.from, to: r.to, via: "status check" });
      view = (await getPaymentView(id)) ?? view;
    } catch (e) {
      console.error("[payment] status check failed", id, (e as Error).message);
    }
  }

  return Response.json(
    {
      payment: {
        id: view.id,
        status: view.status,
        total: view.total,
        coin: view.coin,
        paymentStatus: view.paymentStatus,
        payAmount: view.payAmount,
        payAddress: view.payAddress,
        paidAt: view.paidAt,
      },
    },
    { headers: { "cache-control": "private, no-store" } }
  );
}
